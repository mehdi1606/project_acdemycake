package com.academy.service.notify;

import com.academy.dto.response.CommentResponse.Mention;
import com.academy.entity.CommunityComment;
import com.academy.entity.CommunityPost;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Who hears about what in the community, in English and Arabic. Every notification lands in
 * the member's bell and on their phone/computer if they turned notifications on.
 *
 * <ul>
 *   <li>Instructors and admins: every new post. Admins (moderators) also every new comment.</li>
 *   <li>Members: comments on their posts, replies to their comments, being tagged,
 *       likes on their posts and comments, and a comment of theirs removed by a moderator.</li>
 * </ul>
 * Nobody is notified about their own action, and each person gets at most one notification per comment.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CommunityNotifier {

    private final NotificationService notifications;
    private final UserRepository users;

    public void newPost(User author, CommunityPost post) {
        String what = excerpt(post.getTitle() != null && !post.getTitle().isBlank() ? post.getTitle() : post.getContent());
        for (User staff : staff()) {
            if (same(staff, author)) continue;
            notifications.notify(staff,
                    "New post in the community", author.getFullName() + ": " + what,
                    "منشور جديد في المجتمع", author.getFullName() + ": " + what,
                    NotificationType.COMMUNITY, link(post), null, true);
        }
    }

    public void newComment(User actor, CommunityPost post, CommunityComment parent, CommunityComment comment, List<Mention> mentions) {
        String said = actor.getFullName() + ": " + excerpt(comment.getContent());
        Set<UUID> done = new LinkedHashSet<>();
        done.add(actor.getId());

        if (parent != null && done.add(parent.getUser().getId())) {
            notifications.notify(parent.getUser(),
                    "New reply to your comment", said,
                    "ردّ جديد على تعليقكم", said,
                    NotificationType.COMMUNITY, link(post), null, true);
        }
        mentioned(actor, post, comment, mentions, done);
        if (done.add(post.getUser().getId())) {
            notifications.notify(post.getUser(),
                    "New comment on your post", said,
                    "تعليق جديد على منشوركم", said,
                    NotificationType.COMMUNITY, link(post), null, true);
        }
        String where = excerpt(post.getTitle() != null && !post.getTitle().isBlank() ? post.getTitle() : post.getContent());
        // Instructors hear about posts, not every comment; admins keep comments to moderate them.
        for (User staff : users.findByRoleAndIsDeletedFalse(UserRole.ADMIN)) {
            if (!done.add(staff.getId())) continue;
            notifications.notify(staff,
                    "New comment in the community", said + " (« " + where + " »)",
                    "تعليق جديد في المجتمع", said + " (« " + where + " »)",
                    NotificationType.COMMUNITY, link(post), null, true);
        }
    }

    /** People newly tagged in an edited comment. */
    public void mentionedOnEdit(User actor, CommunityPost post, CommunityComment comment, List<Mention> added) {
        Set<UUID> done = new LinkedHashSet<>();
        done.add(actor.getId());
        mentioned(actor, post, comment, added, done);
    }

    public void postLiked(User actor, CommunityPost post) {
        if (same(actor, post.getUser())) return;
        notifications.notify(post.getUser(),
                "New like", actor.getFullName() + " liked your post",
                "إعجاب جديد", "إعجاب جديد بمنشوركم من " + actor.getFullName(),
                NotificationType.COMMUNITY, link(post), "pl:" + post.getId() + ":" + actor.getId(), true);
    }

    public void commentLiked(User actor, CommunityComment comment) {
        if (same(actor, comment.getUser())) return;
        notifications.notify(comment.getUser(),
                "New like", actor.getFullName() + " liked your comment: " + excerpt(comment.getContent()),
                "إعجاب جديد", "إعجاب جديد بتعليقكم من " + actor.getFullName() + ": " + excerpt(comment.getContent()),
                NotificationType.COMMUNITY, link(comment.getPost()), "cl:" + comment.getId() + ":" + actor.getId(), true);
    }

    /** A moderator removed someone else's comment: the author is told why it disappeared. */
    public void commentRemovedByModerator(User moderator, CommunityComment comment) {
        if (same(moderator, comment.getUser())) return;
        notifications.notify(comment.getUser(),
                "Your comment was removed",
                "A moderator removed your comment \"" + excerpt(comment.getContent()) + "\" because it does not follow the community rules.",
                "تم حذف تعليقكم",
                "حذف أحد المشرفين تعليقكم «" + excerpt(comment.getContent()) + "» لأنه لا يحترم قواعد المجتمع.",
                NotificationType.COMMUNITY, link(comment.getPost()), null, true);
    }

    private void mentioned(User actor, CommunityPost post, CommunityComment comment, List<Mention> mentions, Set<UUID> done) {
        if (mentions == null || mentions.isEmpty()) return;
        List<UUID> ids = mentions.stream().map(Mention::getId).filter(done::add).toList();
        if (ids.isEmpty()) return;
        String said = actor.getFullName() + ": " + excerpt(comment.getContent());
        for (User u : users.findAllById(ids)) {
            notifications.notify(u,
                    actor.getFullName() + " tagged you in a comment", said,
                    "تمت الإشارة إليكم في تعليق", said,
                    NotificationType.COMMUNITY, link(post), null, true);
        }
    }

    private List<User> staff() {
        List<User> all = new ArrayList<>(users.findByRoleAndIsDeletedFalse(UserRole.INSTRUCTOR));
        all.addAll(users.findByRoleAndIsDeletedFalse(UserRole.ADMIN));
        // a person listed twice is notified once
        Map<UUID, User> byId = all.stream().collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a, java.util.LinkedHashMap::new));
        return new ArrayList<>(byId.values());
    }

    private static boolean same(User a, User b) {
        return a != null && b != null && a.getId().equals(b.getId());
    }

    private static String link(CommunityPost post) {
        return "/community/posts/" + post.getId();
    }

    static String excerpt(String text) {
        if (text == null) return "";
        String one = text.replaceAll("\\s+", " ").trim();
        return one.length() <= 90 ? one : one.substring(0, 89) + "…";
    }
}
