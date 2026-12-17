package com.academy.service.impl;

import com.academy.service.TranslationSupport;

import com.academy.dto.LiveDtos.*;
import com.academy.entity.LiveRegistration;
import com.academy.entity.LiveSession;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ConflictException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.LiveRegistrationRepository;
import com.academy.repository.LiveSessionRepository;
import com.academy.repository.UserRepository;
import com.academy.service.FileStorageService;
import com.academy.service.NotificationService;
import com.academy.service.SettingsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Premium live sessions. Every rule is decided here, never in the browser:
 *  - only an admin creates, schedules or cancels a live and picks its host (an instructor or admin);
 *  - only members with an active membership register (free accounts too while the admin keeps
 *    "lives open to free accounts" on), one seat each, up to the live's capacity
 *    (checked under a row lock, so the last seat cannot be taken twice);
 *  - a join token is issued only to the host, to staff, or to a registered member who may still
 *    watch (active membership, or lives open to free accounts), and only from shortly before the start until the end;
 *  - the token is for that one room and person; viewers can watch and chat, only the host publishes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LiveSessionService {

    /** Viewers may enter the waiting room this long before the start. */
    public static final Duration VIEWER_EARLY = Duration.ofMinutes(15);
    /** The host may open the studio this long before the start, to test camera and sound. */
    public static final Duration HOST_EARLY = Duration.ofMinutes(60);
    /** A live that runs a bit long can still be joined this long after its planned end. */
    public static final Duration LATE_GRACE = Duration.ofMinutes(30);
    public static final Duration MAX_LENGTH = Duration.ofHours(6);
    /** Hard ceiling on seats per live, whatever the configuration says (1 Gbit/s link, ~1.5 Mbit/s per viewer, with headroom). */
    public static final int HARD_CAP = 300;
    public static final int DEFAULT_CAPACITY = 300;
    private static final Set<String> AUDIENCES = Set.of(LiveSession.AUDIENCE_EVERYONE, LiveSession.AUDIENCE_STAFF);
    private static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/jpg", "image/png", "image/webp");
    private static final long MAX_COVER_BYTES = 8L * 1024 * 1024;

    private static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final LiveSessionRepository sessions;
    private final LiveRegistrationRepository registrations;
    private final UserRepository users;
    private final NotificationService notifications;
    private final LiveKitTokenService livekit;
    private final ObjectMapper json;
    private final FileStorageService files;
    private final LiveBroadcastNotifier broadcast;
    private final LiveKitRoomApi roomApi;
    private final SettingsService settings;
    private final JdbcTemplate jdbc;

    /** Most viewers the server is allowed to carry in one live (bandwidth bound), never above HARD_CAP. */
    @Value("${app.livekit.max-capacity:300}")
    private int configuredMaxCapacity;

    private int maxCapacity() {
        return Math.max(1, Math.min(configuredMaxCapacity, HARD_CAP));
    }

    // ── lookups ────────────────────────────────────────────────────────────────

    private LiveSession byId(UUID id) {
        return sessions.findById(id).orElseThrow(() -> new ResourceNotFoundException("Live not found"));
    }

    /** A test live does not exist for members: same answer as an unknown id. */
    private LiveSession visibleTo(LiveSession s, User me) {
        if (s.isStaffOnly() && !isStaff(me)) throw new ResourceNotFoundException("Live not found");
        return s;
    }

    /** A member with an active membership, or any account while lives are open to free accounts. */
    private boolean mayWatch(User u) {
        return u.hasActiveSubscription() || settings.isLivesOpenToFree();
    }

    private static boolean isStaff(User u) {
        return u.getRole() == UserRole.ADMIN || u.getRole() == UserRole.INSTRUCTOR;
    }

    private static boolean isHost(LiveSession s, User u) {
        return s.getHost() != null && s.getHost().getId().equals(u.getId());
    }

    /** Planned end, plus the grace period, or earlier when the live was ended. */
    private static boolean isOver(LiveSession s, Instant now) {
        return s.isClosed() || now.isAfter(s.getEndAt().plus(LATE_GRACE));
    }

    // ── members ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public LivesPage page(User me) {
        Instant now = Instant.now();
        List<LiveSession> open = sessions.findOpen(now.minus(LATE_GRACE));
        List<LiveSession> past = sessions.findPast(now.minus(LATE_GRACE), now.minus(Duration.ofDays(60)));
        if (!isStaff(me)) {
            open = open.stream().filter(s -> !s.isStaffOnly()).toList();
            past = past.stream().filter(s -> !s.isStaffOnly()).toList();
        }
        past = past.subList(0, Math.min(past.size(), 12));
        Map<UUID, Long> counts = counts(Stream.concat(open.stream(), past.stream()).map(LiveSession::getId).toList());
        Set<UUID> mine = mine(me, Stream.concat(open.stream(), past.stream()).map(LiveSession::getId).toList());
        return new LivesPage(now, mayWatch(me), isStaff(me),
                open.stream().map(s -> card(s, me, counts, mine)).toList(),
                past.stream().map(s -> card(s, me, counts, mine)).toList());
    }

    @Transactional(readOnly = true)
    public LiveCard get(UUID id, User me) {
        LiveSession s = visibleTo(byId(id), me);
        return card(s, me, counts(List.of(id)), mine(me, List.of(id)));
    }

    @Transactional
    public LiveCard register(UUID id, User me) {
        LiveSession s = visibleTo(sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found")), me);
        if (s.isStaffOnly()) {
            // Test live: instructors and admins book a seat to try the whole flow (visibleTo already refused members).
        } else if (isStaff(me)) {
            throw new BadRequestException("Staff join without registering.");
        } else if (!mayWatch(me)) {
            throw new ForbiddenException("Lives are for members with an active membership.");
        }
        Instant now = Instant.now();
        if (s.isClosed() || !now.isBefore(s.getEndAt())) {
            throw new BadRequestException("Registration for this live is closed.");
        }
        if (registrations.existsBySessionIdAndUserId(id, me.getId())) {
            return get(id, me);
        }
        if (registrations.countBySessionId(id) >= s.getCapacity()) {
            throw new ConflictException("This live is full.");
        }
        LiveRegistration r = new LiveRegistration();
        r.setSession(s);
        r.setUser(me);
        registrations.saveAndFlush(r);
        String when = WHEN.format(s.getStartAt().atZone(MOROCCO));
        notifications.notify(me,
                "Your seat is booked: " + s.getTitle(),
                "See you live on " + when + " (Morocco time). We will remind you one hour before.",
                "تم حجز مقعدك: " + arTitle(s),
                "نلتقي في البث المباشر يوم " + when + " (بتوقيت المغرب). سنذكرك قبل ساعة من البداية.",
                NotificationType.SYSTEM, "/lives", "live-registered-" + id, false);
        return get(id, me);
    }

    @Transactional
    public LiveCard unregister(UUID id, User me) {
        LiveSession s = sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found"));
        registrations.findBySessionIdAndUserId(s.getId(), me.getId()).ifPresent(r -> {
            registrations.delete(r);
            registrations.flush();
        });
        return get(id, me);
    }

    /** A LiveKit token for this person, if they may be in the room right now. */
    @Transactional
    public JoinInfo join(UUID id, User me) {
        LiveSession s = visibleTo(byId(id), me);
        Instant now = Instant.now();
        if (isOver(s, now)) {
            throw new BadRequestException("This live has ended.");
        }
        String role;
        if (isHost(s, me)) {
            role = "HOST";
            if (now.isBefore(s.getStartAt().minus(HOST_EARLY))) {
                throw new BadRequestException("The studio opens one hour before the start.");
            }
        } else if (me.getRole() == UserRole.ADMIN || me.getRole() == UserRole.INSTRUCTOR) {
            role = "STAFF";
            if (now.isBefore(s.getStartAt().minus(VIEWER_EARLY))) {
                throw new BadRequestException("The room opens 15 minutes before the start.");
            }
            // On a test live staff may have booked a seat: count them as came in.
            registrations.findBySessionIdAndUserId(id, me.getId()).ifPresent(r -> {
                if (r.getFirstJoinedAt() == null) {
                    r.setFirstJoinedAt(now);
                    registrations.save(r);
                }
            });
        } else {
            role = "VIEWER";
            LiveRegistration r = registrations.findBySessionIdAndUserId(id, me.getId())
                    .orElseThrow(() -> new ForbiddenException("Register for this live first."));
            if (!mayWatch(me)) {
                throw new ForbiddenException("Your membership has ended. Renew it to join the live.");
            }
            if (now.isBefore(s.getStartAt().minus(VIEWER_EARLY))) {
                throw new BadRequestException("The room opens 15 minutes before the start.");
            }
            if (r.getFirstJoinedAt() == null) {
                r.setFirstJoinedAt(now);
                registrations.save(r);
            }
        }
        boolean host = "HOST".equals(role);
        boolean live = LiveSession.LIVE.equals(s.getStatus());
        // The host publishes only once the live has started (before that the studio is a local preview);
        // a member publishes only while the host keeps them on stage.
        String[] sources;
        if (host) {
            sources = live ? LiveKitTokenService.HOST_SOURCES : new String[0];
        } else if (live && me.getId().equals(s.getStageGuestId())) {
            role = "GUEST";
            sources = LiveKitTokenService.GUEST_SOURCES;
        } else {
            sources = new String[0];
        }
        // Admins can also host-moderate (remove a disruptive viewer).
        boolean roomAdmin = host || me.getRole() == UserRole.ADMIN;
        Instant expires = now.plus(LiveKitTokenService.TOKEN_TTL);
        String metadata = metadata(role, me);
        String token = livekit.token(s.getRoomName(), me.getId().toString(), displayName(me), metadata,
                sources, roomAdmin, expires);
        return new JoinInfo(livekit.url(), token, s.getRoomName(), role, expires,
                card(s, me, counts(List.of(id)), mine(me, List.of(id))));
    }

    /**
     * The host (or an admin) starts the broadcast. Everyone who may watch is told, once:
     * every member with an active membership for a live open to everyone, staff only for a test live.
     * Sent in the background after this transaction commits, so the button answers at once.
     */
    @Transactional
    public LiveCard goLive(UUID id, User me) {
        LiveSession s = byId(id);
        assertHostOrAdmin(s, me);
        if (s.isClosed()) throw new BadRequestException("This live is closed.");
        Instant now = Instant.now();
        // The studio opens early for camera tests, but nothing reaches members before the start time.
        if (now.isBefore(s.getStartAt())) {
            throw new BadRequestException("You can go live at the start time.");
        }
        if (!LiveSession.LIVE.equals(s.getStatus())) {
            s.setStatus(LiveSession.LIVE);
            s.setWentLiveAt(now);
        }
        boolean tell = s.getLiveNotifiedAt() == null;
        if (tell) s.setLiveNotifiedAt(now);
        sessions.save(s);
        // Let the host publish now. If they are not connected (or the call fails), their next join token allows it.
        try {
            roomApi.setPublish(s.getRoomName(), s.getHost().getId().toString(),
                    List.of("CAMERA", "MICROPHONE", "SCREEN_SHARE", "SCREEN_SHARE_AUDIO"), metadata("HOST", s.getHost()));
        } catch (RuntimeException e) {
            log.info("Live {}: host publish right will come with their next token ({})", id, e.getMessage());
        }
        if (tell) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    broadcast.liveStarted(id);
                }
            });
        }
        return get(id, me);
    }

    @Transactional
    public LiveCard endLive(UUID id, User me) {
        LiveSession s = byId(id);
        assertHostOrAdmin(s, me);
        if (!s.isClosed()) {
            s.setStatus(LiveSession.ENDED);
            s.setEndedAt(Instant.now());
            s.setStageGuestId(null);
            sessions.save(s);
        }
        return get(id, me);
    }

    // ── chat, kept on the server so whoever leaves and comes back sees it all ──

    /** How many of the latest lines a returning viewer gets back. */
    public static final int CHAT_HISTORY = 300;
    private static final int CHAT_MAX = 300;
    private static final int CHAT_PER_MINUTE = 20;

    /** The chat is for whoever may be in the room: the host, staff, or a registered member who may watch. */
    private LiveSession inRoom(UUID id, User me) {
        LiveSession s = visibleTo(byId(id), me);
        if (isHost(s, me) || isStaff(me)) return s;
        if (!registrations.existsBySessionIdAndUserId(id, me.getId())) {
            throw new ForbiddenException("Register for this live first.");
        }
        if (!mayWatch(me)) {
            throw new ForbiddenException("Your membership has ended. Renew it to join the live.");
        }
        return s;
    }

    private record ChatRow(String clientId, UUID userId, String kind, String text, Instant at) {}

    @Transactional(readOnly = true)
    public List<ChatLine> chat(UUID id, User me) {
        LiveSession s = inRoom(id, me);
        List<ChatRow> rows = new ArrayList<>(jdbc.query(
                "SELECT client_id, user_id, kind, text, created_at FROM live_chat_messages"
                        + " WHERE session_id = ? ORDER BY id DESC LIMIT ?",
                (rs, i) -> new ChatRow(rs.getString(1), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5).toInstant()),
                id, CHAT_HISTORY));
        Collections.reverse(rows);
        Map<UUID, String> names = new HashMap<>();
        users.findAllById(rows.stream().map(ChatRow::userId).distinct().toList())
                .forEach(u -> names.put(u.getId(), displayName(u)));
        UUID hostId = s.getHost().getId();
        return rows.stream().map(r -> new ChatLine(r.clientId(), names.getOrDefault(r.userId(), "—"), r.text(),
                "question".equals(r.kind()), hostId.equals(r.userId()), me.getId().equals(r.userId()), r.at())).toList();
    }

    @Transactional
    public ChatLine postChat(UUID id, ChatRequest req, User me) {
        LiveSession s = inRoom(id, me);
        if (isOver(s, Instant.now())) throw new BadRequestException("This live has ended.");
        if (Boolean.TRUE.equals(me.getIsBanned())) throw new ForbiddenException("You cannot write in this chat.");
        String clientId = req == null ? null : req.clientId();
        if (clientId == null || !clientId.matches("[A-Za-z0-9_-]{8,64}")) throw new BadRequestException("Bad message id.");
        String text = req.text() == null ? "" : req.text().trim();
        if (text.isEmpty()) throw new BadRequestException("Empty message.");
        if (text.length() > CHAT_MAX) text = text.substring(0, CHAT_MAX);
        boolean host = isHost(s, me);
        String kind = !host && "question".equals(req.kind()) ? "question" : "chat";
        Integer recent = jdbc.queryForObject(
                "SELECT count(*) FROM live_chat_messages WHERE session_id = ? AND user_id = ? AND created_at > now() - interval '1 minute'",
                Integer.class, id, me.getId());
        if (recent != null && recent >= CHAT_PER_MINUTE) throw new BadRequestException("Slow down a little.");
        jdbc.update("INSERT INTO live_chat_messages (session_id, user_id, client_id, kind, text) VALUES (?, ?, ?, ?, ?)"
                + " ON CONFLICT (session_id, client_id) DO NOTHING", id, me.getId(), clientId, kind, text);
        return new ChatLine(clientId, displayName(me), text, "question".equals(kind), host, true, Instant.now());
    }

    // ── questions for the chef, sent once the live is announced ────────────────

    public static final int QUESTIONS_PER_PERSON = 3;
    public static final int QUESTION_MAX = 600;
    public static final int QUESTION_IMAGES_MAX = 3;
    private static final String QUESTION_PHOTO_DIR = "live-questions";

    private long questionCount(UUID sessionId) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM live_questions WHERE session_id = ?", Long.class, sessionId);
        return n == null ? 0 : n;
    }

    /** The host and staff read every question; they prepare the answers. */
    private static boolean seesAllQuestions(LiveSession s, User me) {
        return isHost(s, me) || isStaff(me);
    }

    /** Anyone who may watch this live can ask, from the announcement until the live is over. */
    private boolean mayAsk(LiveSession s, User me) {
        return !isHost(s, me) && !isOver(s, Instant.now()) && !Boolean.TRUE.equals(me.getIsBanned())
                && (isStaff(me) || mayWatch(me));
    }

    private record QuestionRow(long id, UUID userId, String text, String images, boolean answered, Instant at) {}

    @Transactional(readOnly = true)
    public QuestionsView questions(UUID id, User me) {
        LiveSession s = visibleTo(byId(id), me);
        boolean all = seesAllQuestions(s, me);
        String sql = "SELECT id, user_id, text, images, answered, created_at FROM live_questions WHERE session_id = ?"
                + (all ? "" : " AND user_id = ?") + " ORDER BY id";
        Object[] args = all ? new Object[]{id} : new Object[]{id, me.getId()};
        List<QuestionRow> rows = jdbc.query(sql, (rs, i) -> new QuestionRow(rs.getLong(1), rs.getObject(2, UUID.class),
                rs.getString(3), rs.getString(4), rs.getBoolean(5), rs.getTimestamp(6).toInstant()), args);
        Map<UUID, User> people = new HashMap<>();
        users.findAllById(rows.stream().map(QuestionRow::userId).distinct().toList()).forEach(u -> people.put(u.getId(), u));
        List<LiveQuestion> list = rows.stream().map(r -> {
            User u = people.get(r.userId());
            return new LiveQuestion(r.id(), u == null ? "—" : displayName(u), u == null ? null : u.getAvatarUrl(),
                    r.text(), splitImages(r.images()), r.answered(), me.getId().equals(r.userId()), r.at());
        }).toList();
        return new QuestionsView(mayAsk(s, me), all, QUESTIONS_PER_PERSON, QUESTION_MAX, QUESTION_IMAGES_MAX, questionCount(id), list);
    }

    private static List<String> splitImages(String stored) {
        if (stored == null || stored.isBlank()) return List.of();
        return java.util.Arrays.stream(stored.split("\n")).map(String::trim).filter(x -> !x.isEmpty()).toList();
    }

    /** Only photos uploaded through the question photo upload are kept (at most 3), one per line. */
    private String cleanImages(List<String> raw) {
        if (raw == null || raw.isEmpty()) return null;
        String base = files.getFileUrl(QUESTION_PHOTO_DIR + "/");
        java.util.LinkedHashSet<String> ok = new java.util.LinkedHashSet<>();
        for (String u : raw) {
            if (u == null) continue;
            String url = u.trim();
            if (!url.startsWith(base) || !url.substring(base.length()).matches("[0-9a-fA-F-]{36}\\.(jpg|png|webp)")) {
                throw new BadRequestException("A photo could not be attached. Add it again.");
            }
            ok.add(url);
        }
        if (ok.size() > QUESTION_IMAGES_MAX) throw new BadRequestException("Up to " + QUESTION_IMAGES_MAX + " photos per question.");
        return ok.isEmpty() ? null : String.join("\n", ok);
    }

    /** A photo for a question (JPG, PNG or WebP, checked by its bytes), by someone who may ask. */
    public String uploadQuestionPhoto(UUID id, MultipartFile file, User me) {
        LiveSession s = visibleTo(byId(id), me);
        if (!mayAsk(s, me) && !seesAllQuestions(s, me)) throw new ForbiddenException("Questions are closed for this live.");
        if (file == null || file.isEmpty()) throw new BadRequestException("Choose a photo.");
        if (file.getSize() > MAX_COVER_BYTES) throw new BadRequestException("The photo must be 8 MB or less.");
        byte[] bytes;
        try { bytes = file.getBytes(); } catch (IOException e) { throw new BadRequestException("The photo could not be read."); }
        String ext = imageType(bytes);
        if (ext == null) throw new BadRequestException("Use a JPG, PNG or WebP photo.");
        return files.getFileUrl(files.storeBytes(bytes, QUESTION_PHOTO_DIR, ext));
    }

    private static String cleanQuestion(String raw) {
        String text = raw == null ? "" : raw.trim();
        if (text.isEmpty()) throw new BadRequestException("Write your question first.");
        return text.length() > QUESTION_MAX ? text.substring(0, QUESTION_MAX) : text;
    }

    @Transactional
    public QuestionsView ask(UUID id, QuestionRequest req, User me) {
        LiveSession s = visibleTo(sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found")), me);
        if (!mayAsk(s, me)) throw new ForbiddenException("Questions are closed for this live.");
        String text = cleanQuestion(req == null ? null : req.text());
        Integer mine = jdbc.queryForObject("SELECT count(*) FROM live_questions WHERE session_id = ? AND user_id = ?",
                Integer.class, id, me.getId());
        if (mine != null && mine >= QUESTIONS_PER_PERSON) {
            throw new BadRequestException("You already sent " + QUESTIONS_PER_PERSON + " questions for this live: edit one of them.");
        }
        String images = cleanImages(req.images());
        jdbc.update("INSERT INTO live_questions (session_id, user_id, text, images) VALUES (?, ?, ?, ?)", id, me.getId(), text, images);
        return questions(id, me);
    }

    /** The author rewrites a question until the live starts. */
    @Transactional
    public QuestionsView editQuestion(UUID id, long questionId, QuestionRequest req, User me) {
        LiveSession s = visibleTo(byId(id), me);
        if (!Instant.now().isBefore(s.getStartAt()) || isOver(s, Instant.now())) {
            throw new BadRequestException("The live has started: questions can no longer be changed.");
        }
        String text = cleanQuestion(req == null ? null : req.text());
        String images = cleanImages(req.images());
        int n = jdbc.update("UPDATE live_questions SET text = ?, images = ?, updated_at = now() WHERE id = ? AND session_id = ? AND user_id = ?",
                text, images, questionId, id, me.getId());
        if (n == 0) throw new ResourceNotFoundException("Question not found");
        return questions(id, me);
    }

    /** The author removes their question before the start; the host and staff can always remove one. */
    @Transactional
    public QuestionsView deleteQuestion(UUID id, long questionId, User me) {
        LiveSession s = visibleTo(byId(id), me);
        int n;
        if (seesAllQuestions(s, me)) {
            n = jdbc.update("DELETE FROM live_questions WHERE id = ? AND session_id = ?", questionId, id);
        } else {
            if (!Instant.now().isBefore(s.getStartAt())) {
                throw new BadRequestException("The live has started: questions can no longer be removed.");
            }
            n = jdbc.update("DELETE FROM live_questions WHERE id = ? AND session_id = ? AND user_id = ?", questionId, id, me.getId());
        }
        if (n == 0) throw new ResourceNotFoundException("Question not found");
        return questions(id, me);
    }

    /** The host (or staff) ticks a question off once it is answered. */
    @Transactional
    public QuestionsView markAnswered(UUID id, long questionId, boolean answered, User me) {
        LiveSession s = visibleTo(byId(id), me);
        if (!seesAllQuestions(s, me)) throw new ForbiddenException("Only the host can do this.");
        int n = jdbc.update("UPDATE live_questions SET answered = ?, updated_at = now() WHERE id = ? AND session_id = ?",
                answered, questionId, id);
        if (n == 0) throw new ResourceNotFoundException("Question not found");
        return questions(id, me);
    }

    // ── guest on stage (one at a time) ─────────────────────────────────────────

    /**
     * The host (or an admin) brings one member on stage: the server lets that person publish
     * camera and microphone. A guest already on stage goes back to watching first.
     */
    @Transactional(noRollbackFor = ConflictException.class)
    public LiveCard inviteToStage(UUID id, UUID userId, User me) {
        LiveSession s = sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found"));
        assertHostOrAdmin(s, me);
        if (!LiveSession.LIVE.equals(s.getStatus())) {
            throw new BadRequestException("Go live first, then invite someone on stage.");
        }
        User guest = users.findById(userId).orElseThrow(() -> new ResourceNotFoundException("Member not found"));
        if (isHost(s, guest)) throw new BadRequestException("You are already on stage.");
        boolean allowed = isStaff(guest)
                || (!s.isStaffOnly() && mayWatch(guest)
                    && registrations.existsBySessionIdAndUserId(id, guest.getId()));
        if (!allowed || Boolean.TRUE.equals(guest.getIsBanned())) {
            throw new ForbiddenException("This person cannot join the stage.");
        }
        UUID previous = s.getStageGuestId();
        if (previous != null && !previous.equals(userId)) {
            revoke(s, previous);
            s.setStageGuestId(null);
            sessions.save(s);
        }
        // If the person already left the room this throws (409) and the stage stays empty.
        roomApi.setPublish(s.getRoomName(), guest.getId().toString(), List.of("CAMERA", "MICROPHONE"),
                metadata("GUEST", guest));
        s.setStageGuestId(guest.getId());
        sessions.save(s);
        return get(id, me);
    }

    /** The host (or an admin) sends the guest back to watching, or the guest leaves the stage. */
    @Transactional
    public LiveCard leaveStage(UUID id, User me) {
        LiveSession s = sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found"));
        UUID guest = s.getStageGuestId();
        if (guest == null) return get(id, me);
        if (!guest.equals(me.getId())) assertHostOrAdmin(s, me);
        revoke(s, guest);
        s.setStageGuestId(null);
        sessions.save(s);
        return get(id, me);
    }

    /** Back to watch-only; ignores a guest who already left the room. */
    private void revoke(LiveSession s, UUID userId) {
        User u = users.findById(userId).orElse(null);
        String role = u != null && isStaff(u) ? "STAFF" : "VIEWER";
        try {
            roomApi.setPublish(s.getRoomName(), userId.toString(), List.of(), u == null ? null : metadata(role, u));
        } catch (ConflictException gone) {
            // not in the room any more: nothing to take back
        }
    }

    private void assertHostOrAdmin(LiveSession s, User me) {
        if (!isHost(s, me) && me.getRole() != UserRole.ADMIN) {
            throw new ForbiddenException("Only the host can do this.");
        }
    }

    // ── admin ──────────────────────────────────────────────────────────────────

    public LiveConfig config() {
        return new LiveConfig(maxCapacity(), Math.min(DEFAULT_CAPACITY, maxCapacity()), livekit.isConfigured());
    }

    @Transactional(readOnly = true)
    public List<HostOption> hosts() {
        return Stream.concat(
                        users.findByRoleAndIsDeletedFalse(UserRole.INSTRUCTOR).stream(),
                        users.findByRoleAndIsDeletedFalse(UserRole.ADMIN).stream())
                .filter(u -> !Boolean.TRUE.equals(u.getIsBanned()))
                .sorted(Comparator.comparing(u -> Optional.ofNullable(u.getFullName()).orElse("")))
                .map(u -> new HostOption(u.getId(), displayName(u), u.getRole().name(), u.getAvatarUrl()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminLive> adminList() {
        List<LiveSession> all = sessions.findAllForAdmin();
        List<UUID> ids = all.stream().map(LiveSession::getId).toList();
        Map<UUID, Long> counts = counts(ids);
        return all.stream().map(s -> adminView(s, counts.getOrDefault(s.getId(), 0L), joinedCount(s.getId()))).toList();
    }

    @Transactional
    public AdminLive create(LiveRequest req) {
        LiveSession s = new LiveSession();
        s.setRoomName("live-" + UUID.randomUUID());
        apply(s, req, 0);
        sessions.save(s);
        return adminView(s, 0, 0);
    }

    @Transactional
    public AdminLive update(UUID id, LiveRequest req) {
        LiveSession s = sessions.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Live not found"));
        if (s.isClosed()) throw new BadRequestException("A finished or cancelled live cannot be edited.");
        long registered = registrations.countBySessionId(id);
        Instant oldStart = s.getStartAt();
        apply(s, req, registered);
        boolean moved = !oldStart.equals(s.getStartAt());
        if (moved) {
            // The one-hour reminder goes out again for the new time.
            if (s.getStartAt().isAfter(Instant.now().plus(Duration.ofMinutes(60)))) {
                s.setReminderSentAt(null);
            }
            String when = WHEN.format(s.getStartAt().atZone(MOROCCO));
            for (LiveRegistration r : registrations.findAllWithUser(id)) {
                notifications.notify(r.getUser(),
                        "New time for " + s.getTitle(),
                        "The live now starts on " + when + " (Morocco time). Your seat is kept.",
                        "موعد جديد: " + arTitle(s),
                        "البث المباشر سيبدأ يوم " + when + " (بتوقيت المغرب). مقعدك محجوز.",
                        NotificationType.SYSTEM, "/lives", "live-moved-" + id + "-" + s.getStartAt().getEpochSecond(), true);
            }
        }
        sessions.save(s);
        return adminView(s, registered, joinedCount(id));
    }

    /** SCHEDULED, LIVE, ENDED or CANCELLED. Cancelling tells every registrant. */
    @Transactional
    public AdminLive setStatus(UUID id, String status) {
        LiveSession s = byId(id);
        String next = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!Set.of(LiveSession.SCHEDULED, LiveSession.LIVE, LiveSession.ENDED, LiveSession.CANCELLED).contains(next)) {
            throw new BadRequestException("Unknown status.");
        }
        if (next.equals(s.getStatus())) return adminView(s, registrations.countBySessionId(id), joinedCount(id));
        Instant now = Instant.now();
        switch (next) {
            case LiveSession.LIVE -> {
                if (now.isBefore(s.getStartAt())) throw new BadRequestException("A live cannot start before its start time.");
                s.setStatus(LiveSession.LIVE);
                if (s.getWentLiveAt() == null) s.setWentLiveAt(now);
            }
            case LiveSession.ENDED -> {
                s.setStatus(LiveSession.ENDED);
                s.setEndedAt(now);
                s.setStageGuestId(null);
            }
            case LiveSession.CANCELLED -> {
                s.setStatus(LiveSession.CANCELLED);
                s.setStageGuestId(null);
                for (LiveRegistration r : registrations.findAllWithUser(id)) {
                    notifications.notify(r.getUser(),
                            "Live cancelled: " + s.getTitle(),
                            "This live will not take place. We will announce the next one soon.",
                            "تم إلغاء البث المباشر: " + arTitle(s),
                            "هذا البث المباشر لن يقام. سنعلن عن الموعد القادم قريبا.",
                            NotificationType.SYSTEM, "/lives", "live-cancelled-" + id, true);
                }
            }
            default -> {
                if (!s.getEndAt().isAfter(now)) throw new BadRequestException("Move the end time first: it is already past.");
                s.setStatus(LiveSession.SCHEDULED);
                s.setEndedAt(null);
            }
        }
        sessions.save(s);
        return adminView(s, registrations.countBySessionId(id), joinedCount(id));
    }

    @Transactional
    public void delete(UUID id) {
        LiveSession s = byId(id);
        if (!s.isClosed() && registrations.countBySessionId(id) > 0) {
            throw new BadRequestException("Members are registered: cancel the live first (they are told), then delete it.");
        }
        sessions.delete(s);
    }

    @Transactional(readOnly = true)
    public List<AdminRegistrant> adminRegistrants(UUID id) {
        byId(id);
        return registrations.findAllWithUser(id).stream().map(r -> new AdminRegistrant(
                r.getUser().getId(), displayName(r.getUser()), r.getUser().getEmail(), r.getUser().getPhone(),
                r.getCreatedAt(), r.getFirstJoinedAt(), r.getUser().hasActiveSubscription())).toList();
    }

    private void apply(LiveSession s, LiveRequest req, long registered) {
        if (req == null) throw new BadRequestException("Missing live details.");
        String title = trim(req.title());
        if (title == null) throw new BadRequestException("A title is required.");
        if (title.length() > 200 || length(req.titleAr()) > 200) throw new BadRequestException("The title is too long.");
        if (req.startAt() == null || req.endAt() == null) throw new BadRequestException("Start and end times are required.");
        if (!req.endAt().isAfter(req.startAt())) throw new BadRequestException("The end must be after the start.");
        if (Duration.between(req.startAt(), req.endAt()).compareTo(MAX_LENGTH) > 0) {
            throw new BadRequestException("A live lasts at most 6 hours.");
        }
        if (s.getId() == null && !req.endAt().isAfter(Instant.now())) {
            throw new BadRequestException("The live must end in the future.");
        }
        int max = maxCapacity();
        int capacity = req.capacity() == null ? Math.min(DEFAULT_CAPACITY, max) : req.capacity();
        if (capacity < 1 || capacity > max) {
            throw new BadRequestException("Seats must be between 1 and " + max + " (what the server can carry smoothly).");
        }
        String audience = req.audience() == null || req.audience().isBlank()
                ? LiveSession.AUDIENCE_EVERYONE : req.audience().trim().toUpperCase(Locale.ROOT);
        if (!AUDIENCES.contains(audience)) throw new BadRequestException("Choose who the live is for.");
        if (s.getId() != null && !audience.equals(s.getAudience()) && registered > 0) {
            throw new BadRequestException("Members are already registered: the audience can no longer change.");
        }
        if (capacity < registered) {
            throw new BadRequestException(registered + " members are already registered: capacity cannot be lower.");
        }
        if (req.hostId() == null) throw new BadRequestException("Choose who hosts the live.");
        User host = users.findById(req.hostId()).orElseThrow(() -> new BadRequestException("Host not found."));
        if (!(host.getRole() == UserRole.INSTRUCTOR || host.getRole() == UserRole.ADMIN)
                || Boolean.TRUE.equals(host.getIsDeleted()) || Boolean.TRUE.equals(host.getIsBanned())) {
            throw new BadRequestException("The host must be an active instructor or admin.");
        }
        String cover = trim(req.coverUrl());
        if (cover != null && (cover.length() > 500
                || !(cover.startsWith("/") || cover.startsWith("https://") || cover.startsWith("http://")))) {
            throw new BadRequestException("Upload the cover picture again.");
        }
        s.setTitle(title);
        s.setTitleAr(trim(req.titleAr()));
        s.setDescription(trim(req.description()));
        s.setDescriptionAr(trim(req.descriptionAr()));
        s.setCoverUrl(cover);
        s.setHost(host);
        s.setStartAt(req.startAt().truncatedTo(ChronoUnit.SECONDS));
        s.setEndAt(req.endAt().truncatedTo(ChronoUnit.SECONDS));
        s.setCapacity(capacity);
        s.setAudience(audience);
    }

    /** Stores a cover picture (JPG, PNG or WebP, checked by its bytes) and returns its public address. */
    public String uploadCover(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new BadRequestException("Choose a picture.");
        if (file.getSize() > MAX_COVER_BYTES) throw new BadRequestException("The picture must be 8 MB or less.");
        byte[] bytes;
        try { bytes = file.getBytes(); } catch (IOException e) { throw new BadRequestException("The picture could not be read."); }
        String ext = imageType(bytes);
        if (ext == null) throw new BadRequestException("Use a JPG, PNG or WebP picture.");
        return files.getFileUrl(files.storeBytes(bytes, "lives", ext));
    }

    private static String imageType(byte[] b) {
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "jpg";
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "png";
        if (b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "webp";
        return null;
    }

    // ── views ──────────────────────────────────────────────────────────────────

    private LiveCard card(LiveSession s, User me, Map<UUID, Long> counts, Set<UUID> mine) {
        long registered = counts.getOrDefault(s.getId(), 0L);
        User h = s.getHost();
        boolean host = isHost(s, me);
        Instant opens = s.getStartAt().minus(host ? HOST_EARLY : VIEWER_EARLY);
        return new LiveCard(s.getId(),
                TranslationSupport.base(s.getTitle()), TranslationSupport.arabic(s.getTitle(), s.getTitleAr()),
                TranslationSupport.base(s.getDescription()), TranslationSupport.arabic(s.getDescription(), s.getDescriptionAr()),
                s.getCoverUrl(),
                h.getId(), displayName(h), h.getAvatarUrl(),
                s.getStartAt(), s.getEndAt(), effectiveStatus(s), s.getAudience(),
                s.getCapacity(), registered, Math.max(0, s.getCapacity() - registered),
                mine.contains(s.getId()), host, opens, s.getStageGuestId(), questionCount(s.getId()));
    }

    /** A live whose planned end (plus grace) has passed shows as ended even before the job closes it. */
    private static String effectiveStatus(LiveSession s) {
        if (!s.isClosed() && isOver(s, Instant.now())) return LiveSession.ENDED;
        return s.getStatus();
    }

    private AdminLive adminView(LiveSession s, long registered, long joined) {
        User h = s.getHost();
        return new AdminLive(s.getId(), s.getTitle(), s.getTitleAr(), s.getDescription(), s.getDescriptionAr(), s.getCoverUrl(),
                h.getId(), displayName(h), s.getStartAt(), s.getEndAt(), effectiveStatus(s), s.getAudience(),
                s.getCapacity(), registered, joined,
                s.getAnnouncedAt(), s.getReminderSentAt(), s.getWentLiveAt(), s.getEndedAt());
    }

    private long joinedCount(UUID sessionId) {
        return registrations.countBySessionIdAndFirstJoinedAtIsNotNull(sessionId);
    }

    private Map<UUID, Long> counts(Collection<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return registrations.countBySessionIds(ids).stream()
                .collect(Collectors.toMap(r -> (UUID) r[0], r -> ((Number) r[1]).longValue()));
    }

    private Set<UUID> mine(User me, Collection<UUID> ids) {
        if (ids.isEmpty()) return Set.of();
        return new HashSet<>(registrations.findRegisteredSessionIds(me.getId(), ids));
    }

    private String metadata(String role, User me) {
        try {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("role", role);
            if (me.getAvatarUrl() != null) m.put("avatar", me.getAvatarUrl());
            return json.writeValueAsString(m);
        } catch (Exception e) {
            return "{\"role\":\"" + role + "\"}";
        }
    }

    static String displayName(User u) {
        String n = u.getFullName();
        return n == null || n.isBlank() ? "SARALÖWE" : n.trim();
    }

    static String arTitle(LiveSession s) {
        return s.getTitleAr() == null || s.getTitleAr().isBlank() ? s.getTitle() : s.getTitleAr();
    }

    private static String trim(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private static int length(String s) {
        return s == null ? 0 : s.trim().length();
    }
}
