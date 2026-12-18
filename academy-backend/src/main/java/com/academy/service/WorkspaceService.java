package com.academy.service;

import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.UserRepository;
import com.academy.security.UserPrincipal;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * "My Business": a private workspace per member. Items are stored as JSON documents by kind and
 * point to each other by id; all costing, pricing and planning is computed in the browser
 * (tools/engine/business.ts), so the server only stores, checks ownership and limits sizes.
 */
@Service
@RequiredArgsConstructor
public class WorkspaceService {

    /** The kinds of item a workspace holds, with the most rows a member can keep of each. */
    public static final Map<String, Integer> KINDS = Map.of(
            "ingredient", 1500,
            "preparation", 600,
            "recipe", 800,
            "product", 800,
            "expense", 600,
            "customer", 2000,
            "quote", 3000,
            "plan", 600,
            "shopping", 400);
    private static final int MAX_JSON_CHARS = 60_000;

    private final NamedParameterJdbcTemplate jdbc;
    private final UserRepository users;
    private final ObjectMapper mapper;
    private final SettingsService platform;

    /**
     * Active members and staff, as for the other Chef's tools. Until the admin launches
     * My Business, only the admin can open it (everyone else sees "coming soon").
     */
    public void requireAccess(UserPrincipal me) {
        if (me == null) throw new ForbiddenException("Sign in first");
        if (me.getRole() == UserRole.ADMIN) return;
        if (!platform.isBusinessLaunched()) throw new ForbiddenException("My Business opens soon");
        if (me.getRole() == UserRole.INSTRUCTOR) return;
        User u = users.findById(me.getId()).orElseThrow(() -> new ForbiddenException("Sign in first"));
        if (!u.hasActiveSubscription()) throw new ForbiddenException("My Business is for members");
    }

    // ── Launch and pre-registration ─────────────────────────────────────────────

    /** Whether My Business is open, and whether this member asked to be told when it opens. */
    public Map<String, Object> launchStatus(UserPrincipal me) {
        if (me == null) throw new ForbiddenException("Sign in first");
        Integer mine = jdbc.queryForObject("SELECT COUNT(*) FROM business_waitlist WHERE user_id = :u", Map.of("u", me.getId()), Integer.class);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("launched", platform.isBusinessLaunched());
        out.put("preRegistered", mine != null && mine > 0);
        if (me.getRole() == UserRole.ADMIN) {
            out.put("preRegisteredCount", jdbc.queryForObject("SELECT COUNT(*) FROM business_waitlist", Map.of(), Integer.class));
        }
        return out;
    }

    @Transactional
    public Map<String, Object> preRegister(UserPrincipal me, boolean on) {
        if (me == null) throw new ForbiddenException("Sign in first");
        if (on) {
            jdbc.update("INSERT INTO business_waitlist (user_id) VALUES (:u) ON CONFLICT (user_id) DO NOTHING", Map.of("u", me.getId()));
        } else {
            jdbc.update("DELETE FROM business_waitlist WHERE user_id = :u", Map.of("u", me.getId()));
        }
        return launchStatus(me);
    }

    /** Everything the member has: settings plus every item, grouped by kind. */
    public Map<String, Object> all(UserPrincipal me) {
        requireAccess(me);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("settings", settings(me.getId()));
        Map<String, List<Map<String, Object>>> items = new LinkedHashMap<>();
        for (String k : KINDS.keySet()) items.put(k, new ArrayList<>());
        jdbc.query("SELECT id, kind, data::text AS data, created_at, updated_at FROM workspace_items WHERE user_id = :u ORDER BY created_at",
                Map.of("u", me.getId()), rs -> {
                    List<Map<String, Object>> list = items.get(rs.getString("kind"));
                    if (list == null) return;
                    list.add(row(rs.getObject("id", UUID.class), rs.getString("data"),
                            rs.getTimestamp("created_at"), rs.getTimestamp("updated_at")));
                });
        out.put("items", items);
        return out;
    }

    @Transactional
    public Map<String, Object> create(UserPrincipal me, String kind, Map<String, Object> data) {
        requireAccess(me);
        checkKind(kind);
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM workspace_items WHERE user_id = :u AND kind = :k",
                Map.of("u", me.getId(), "k", kind), Integer.class);
        if (count != null && count >= KINDS.get(kind)) throw new BadRequestException("Limit reached for " + kind);
        String json = toJson(data);
        UUID id = jdbc.queryForObject("""
                INSERT INTO workspace_items (user_id, kind, data) VALUES (:u, :k, CAST(:d AS JSONB)) RETURNING id""",
                new MapSqlParameterSource().addValue("u", me.getId()).addValue("k", kind).addValue("d", json), UUID.class);
        return one(me, id);
    }

    @Transactional
    public Map<String, Object> update(UserPrincipal me, UUID id, Map<String, Object> data) {
        requireAccess(me);
        int n = jdbc.update("UPDATE workspace_items SET data = CAST(:d AS JSONB), updated_at = NOW() WHERE id = :id AND user_id = :u",
                new MapSqlParameterSource().addValue("d", toJson(data)).addValue("id", id).addValue("u", me.getId()));
        if (n == 0) throw new ResourceNotFoundException("Item not found");
        return one(me, id);
    }

    @Transactional
    public void delete(UserPrincipal me, UUID id) {
        requireAccess(me);
        int n = jdbc.update("DELETE FROM workspace_items WHERE id = :id AND user_id = :u", Map.of("id", id, "u", me.getId()));
        if (n == 0) throw new ResourceNotFoundException("Item not found");
    }

    @Transactional
    public Map<String, Object> saveSettings(UserPrincipal me, Map<String, Object> data) {
        requireAccess(me);
        jdbc.update("""
                INSERT INTO workspace_settings (user_id, data, updated_at) VALUES (:u, CAST(:d AS JSONB), NOW())
                ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()""",
                new MapSqlParameterSource().addValue("u", me.getId()).addValue("d", toJson(data)));
        return settings(me.getId());
    }

    // ── helpers ─────────────────────────────────────────────────────────────

    private Map<String, Object> settings(UUID userId) {
        List<String> rows = jdbc.queryForList("SELECT data::text FROM workspace_settings WHERE user_id = :u",
                Map.of("u", userId), String.class);
        return rows.isEmpty() ? new LinkedHashMap<>() : parse(rows.get(0));
    }

    private Map<String, Object> one(UserPrincipal me, UUID id) {
        List<Map<String, Object>> rows = jdbc.query(
                "SELECT id, data::text AS data, created_at, updated_at FROM workspace_items WHERE id = :id AND user_id = :u",
                Map.of("id", id, "u", me.getId()),
                (rs, i) -> row(rs.getObject("id", UUID.class), rs.getString("data"), rs.getTimestamp("created_at"), rs.getTimestamp("updated_at")));
        if (rows.isEmpty()) throw new ResourceNotFoundException("Item not found");
        return rows.get(0);
    }

    private Map<String, Object> row(UUID id, String json, java.sql.Timestamp created, java.sql.Timestamp updated) {
        Map<String, Object> m = parse(json);
        m.put("id", id.toString());
        m.put("createdAt", created == null ? null : created.toLocalDateTime().toString());
        m.put("updatedAt", updated == null ? null : updated.toLocalDateTime().toString());
        return m;
    }

    private void checkKind(String kind) {
        if (kind == null || !KINDS.containsKey(kind)) throw new BadRequestException("Unknown item kind");
    }

    private String toJson(Map<String, Object> data) {
        Map<String, Object> clean = data == null ? new LinkedHashMap<>() : new LinkedHashMap<>(data);
        clean.remove("id");
        clean.remove("createdAt");
        clean.remove("updatedAt");
        try {
            String json = mapper.writeValueAsString(clean);
            if (json.length() > MAX_JSON_CHARS) throw new BadRequestException("This item is too large");
            return json;
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new BadRequestException("Invalid data");
        }
    }

    private Map<String, Object> parse(String json) {
        try {
            Map<String, Object> m = mapper.readValue(json == null ? "{}" : json, new TypeReference<LinkedHashMap<String, Object>>() {});
            return m == null ? new LinkedHashMap<>() : m;
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }
}
