package com.academy.service;

import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.UserRepository;
import com.academy.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

/**
 * Seasonal pack orders: the New Year box (page /ordern). No online payment, the
 * customer leaves their details and the team calls back to confirm.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PackOrderService {

    public static final String PACK = "COFFRET_NOUVEL_AN_2027";
    public static final BigDecimal PRICE = new BigDecimal("450.00");
    private static final int MAX_QTY = 10;
    private static final int ORDERS_PER_IP_PER_HOUR = 6;
    private static final Set<String> STATUSES = Set.of("NEW", "CONTACTED", "CONFIRMED", "DELIVERED", "CANCELLED");
    private static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final NamedParameterJdbcTemplate jdbc;
    private final SettingsService settings;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public Map<String, Object> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("open", settings.isCoffretOpen());
        out.put("price", PRICE);
        out.put("days", DAYS.stream().map(LocalDate::toString).toList());
        return out;
    }

    public record OrderRequest(String name, String phone, String city, String deliveryMode, String address,
                               String wantedDate, Integer quantity, String note) {}

    @Transactional
    public Map<String, Object> place(OrderRequest req, UserPrincipal me, String ip) {
        if (req == null) throw new BadRequestException("Fill in the form");
        if (!settings.isCoffretOpen()) throw new BadRequestException("Orders for the New Year box are closed");
        Integer recent = jdbc.queryForObject("""
                SELECT COUNT(*) FROM pack_orders WHERE ip_address = :ip AND created_at > NOW() - INTERVAL '1 hour'""",
                Map.of("ip", ip == null ? "" : ip), Integer.class);
        if (recent != null && recent >= ORDERS_PER_IP_PER_HOUR) {
            throw new BadRequestException("Too many orders in a short time. Please call us on WhatsApp.");
        }
        String name = text(req.name(), "Name", 2, 120);
        String phone = req.phone() == null ? "" : req.phone().replaceAll("[^0-9+]", "");
        int digits = phone.replace("+", "").length();
        if (digits < 9 || digits > 15) throw new BadRequestException("Check the phone number");
        String city = text(req.city(), "City", 2, 80);
        String mode = "PICKUP".equalsIgnoreCase(req.deliveryMode()) ? "PICKUP" : "DELIVERY";
        String address = "DELIVERY".equals(mode) ? text(req.address(), "Address", 5, 400) : optional(req.address(), 400);
        LocalDate date = wantedDate(req.wantedDate());
        int qty = req.quantity() == null ? 1 : req.quantity();
        if (qty < 1 || qty > MAX_QTY) throw new BadRequestException("Choose between 1 and " + MAX_QTY + " boxes");
        String note = optional(req.note(), 600);
        BigDecimal total = PRICE.multiply(BigDecimal.valueOf(qty));
        UUID userId = me == null || me.getRole() == UserRole.ADMIN ? null : me.getId();

        UUID id = UUID.randomUUID();
        String ref = newRef();
        jdbc.update("""
                INSERT INTO pack_orders (id, ref, pack, quantity, unit_price, total, customer_name, phone, city,
                  delivery_mode, address, wanted_date, note, user_id, ip_address)
                VALUES (:id, :ref, :pack, :qty, :price, :total, :name, :phone, :city, :mode, :address, :date,
                  :note, :uid, :ip)""",
                new MapSqlParameterSource()
                        .addValue("id", id).addValue("ref", ref).addValue("pack", PACK).addValue("qty", qty)
                        .addValue("price", PRICE).addValue("total", total).addValue("name", name)
                        .addValue("phone", phone).addValue("city", city).addValue("mode", mode)
                        .addValue("address", address).addValue("date", date == null ? null : java.sql.Date.valueOf(date))
                        .addValue("note", note).addValue("uid", userId)
                        .addValue("ip", ip == null ? null : ip.length() > 64 ? ip.substring(0, 64) : ip));
        alertAdmins(ref, name, city, qty, total);
        return Map.of("ref", ref, "total", total);
    }

    private void alertAdmins(String ref, String name, String city, int qty, BigDecimal total) {
        String line = name + " · " + city + " · " + qty + " × " + PRICE.stripTrailingZeros().toPlainString()
                + " = " + total.stripTrailingZeros().toPlainString() + " DH";
        for (User admin : userRepository.findByRoleAndIsDeletedFalse(UserRole.ADMIN)) {
            try {
                notificationService.notify(admin, "New Year box order " + ref, line,
                        "طلب جديد لصندوق رأس السنة " + ref, line,
                        NotificationType.SYSTEM, "/admin/pack-orders", "pack-order-" + ref, true);
            } catch (Exception e) {
                log.warn("Could not notify admin {} of pack order {}: {}", admin.getEmail(), ref, e.toString());
            }
        }
    }

    // ── Admin ────────────────────────────────────────────────────────────────

    public Map<String, Object> adminList() {
        List<Map<String, Object>> orders = jdbc.queryForList("""
                SELECT o.id, o.ref, o.quantity, o.unit_price AS "unitPrice", o.total, o.customer_name AS "name",
                       o.phone, o.city, o.delivery_mode AS "deliveryMode", o.address, to_char(o.wanted_date, 'YYYY-MM-DD') AS "wantedDate",
                       o.note, o.status, o.admin_note AS "adminNote", o.created_at AS "createdAt",
                       o.updated_at AS "updatedAt", u.email AS "memberEmail"
                FROM pack_orders o LEFT JOIN users u ON u.id = o.user_id
                WHERE o.pack = :pack ORDER BY o.created_at DESC""", Map.of("pack", PACK));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("open", settings.isCoffretOpen());
        out.put("price", PRICE);
        out.put("orders", orders);
        return out;
    }

    public record UpdateRequest(String status, String adminNote) {}

    @Transactional
    public void update(UUID id, UpdateRequest req) {
        if (req == null) throw new BadRequestException("Nothing to change");
        MapSqlParameterSource p = new MapSqlParameterSource("id", id);
        List<String> sets = new ArrayList<>();
        if (req.status() != null) {
            String s = req.status().trim().toUpperCase(Locale.ROOT);
            if (!STATUSES.contains(s)) throw new BadRequestException("Unknown status");
            sets.add("status = :status");
            p.addValue("status", s);
        }
        if (req.adminNote() != null) {
            sets.add("admin_note = :note");
            p.addValue("note", optional(req.adminNote(), 600));
        }
        if (sets.isEmpty()) throw new BadRequestException("Nothing to change");
        int n = jdbc.update("UPDATE pack_orders SET " + String.join(", ", sets) + ", updated_at = NOW() WHERE id = :id", p);
        if (n == 0) throw new ResourceNotFoundException("Order", "id", id);
    }

    public void setOpen(boolean open) {
        settings.setCoffretOpen(open);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /** The only days the New Year box is made: 24, 25, 30 and 31 December 2026. */
    public static final List<LocalDate> DAYS = List.of(
            LocalDate.of(2026, 12, 24), LocalDate.of(2026, 12, 25),
            LocalDate.of(2026, 12, 30), LocalDate.of(2026, 12, 31));

    private static LocalDate wantedDate(String raw) {
        if (raw == null || raw.isBlank()) throw new BadRequestException("Choose the day you want your box");
        LocalDate d;
        try {
            d = LocalDate.parse(raw.trim());
        } catch (Exception e) {
            throw new BadRequestException("Choose the day you want your box");
        }
        if (!DAYS.contains(d)) throw new BadRequestException("The box is only available on 24, 25, 30 and 31 December");
        if (d.isBefore(LocalDate.now(MOROCCO))) throw new BadRequestException("This day has passed, choose another one");
        return d;
    }

    private static String text(String v, String field, int min, int max) {
        String t = v == null ? "" : v.trim().replaceAll("\\s+", " ");
        if (t.length() < min) throw new BadRequestException(field + " is required");
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static String optional(String v, int max) {
        if (v == null) return null;
        String t = v.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    private String newRef() {
        for (int i = 0; i < 20; i++) {
            String ref = "NY-" + (10000 + RANDOM.nextInt(90000));
            Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM pack_orders WHERE ref = :r", Map.of("r", ref), Integer.class);
            if (n == null || n == 0) return ref;
        }
        return "NY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }
}
