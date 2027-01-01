package com.academy.service;

import com.academy.dto.request.AdminCreateUserRequest;
import com.academy.dto.response.UserResponse;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.UserRepository;
import com.academy.security.UserPrincipal;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.text.Normalizer;
import java.util.*;

/**
 * The boutique: brands sell their products on the platform, without online payment.
 * COD products are ordered and paid cash on delivery; RESERVATION products are accepted
 * or refused by the brand first. Delivery is 1 to 5 working days after confirmation.
 *
 * Public part: anyone can see the brands and, once the admin opens the boutique, their products,
 * and order without an account. Brand part: a BRAND login manages its own brand only (the admin
 * can manage any brand by passing its id). Admin part: brands, their logins and the switches.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BoutiqueService {

    public static final int MAX_IMAGES = 5;
    public static final long MAX_IMAGE_BYTES = 1024 * 1024; // the page compresses photos to 1 MB
    private static final int ORDERS_PER_IP_PER_HOUR = 8;
    private static final Set<String> MODES = Set.of("COD", "RESERVATION");
    private static final Set<String> STATUSES = Set.of("NEW", "CONFIRMED", "REFUSED", "DELIVERED", "CANCELLED");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final NamedParameterJdbcTemplate jdbc;
    private final SettingsService settings;
    private final BerryGameService berryGame;
    private final FileStorageService files;
    private final UserService userService;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final ObjectMapper mapper;

    // ══ Public ═══════════════════════════════════════════════════════════════

    /** Admins and brand logins can look at the boutique while it is on hold. */
    public static boolean canPreview(UserPrincipal me) {
        return me != null && (me.getRole() == UserRole.ADMIN || me.getRole() == UserRole.BRAND);
    }

    public Map<String, Object> status() {
        return Map.of("maintenance", settings.isMaintenance(), "boutiqueOnHold", settings.isBoutiqueOnHold(),
                "livesOpenToFree", settings.isLivesOpenToFree(), "businessLaunched", settings.isBusinessLaunched(), "berryBest", berryGame.best());
    }

    public Map<String, Object> publicBrands(UserPrincipal me) {
        boolean onHold = settings.isBoutiqueOnHold();
        boolean showProducts = !onHold || canPreview(me);
        List<Map<String, Object>> brands = jdbc.query("""
                SELECT b.*, (SELECT COUNT(*) FROM shop_products p WHERE p.brand_id = b.id AND p.active) AS product_count
                FROM shop_brands b WHERE b.active ORDER BY b.sort_order, b.created_at""", Map.of(),
                (rs, i) -> {
                    Map<String, Object> m = brandRow(rs, false);
                    m.put("productCount", showProducts ? rs.getInt("product_count") : 0);
                    return m;
                });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("onHold", onHold);
        out.put("preview", onHold && showProducts);
        out.put("brands", brands);
        return out;
    }

    public Map<String, Object> publicProducts(String brandSlug, UserPrincipal me) {
        boolean onHold = settings.isBoutiqueOnHold();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("onHold", onHold);
        Map<String, Object> brand = null;
        if (brandSlug != null && !brandSlug.isBlank() && !"all".equalsIgnoreCase(brandSlug)) {
            List<Map<String, Object>> found = jdbc.query("SELECT * FROM shop_brands WHERE slug = :s AND active",
                    Map.of("s", brandSlug.trim().toLowerCase()), (rs, i) -> brandRow(rs, false));
            if (found.isEmpty()) throw new ResourceNotFoundException("Brand", "slug", brandSlug);
            brand = found.get(0);
        }
        out.put("brand", brand);
        if (onHold && !canPreview(me)) {
            out.put("products", List.of());
            return out;
        }
        MapSqlParameterSource p = new MapSqlParameterSource();
        String where = "p.active AND b.active";
        if (brand != null) { where += " AND p.brand_id = :brand"; p.addValue("brand", brand.get("id")); }
        out.put("products", jdbc.query("""
                SELECT p.*, b.name AS brand_name, b.slug AS brand_slug, b.logo_url AS brand_logo
                FROM shop_products p JOIN shop_brands b ON b.id = p.brand_id
                WHERE\s""" + where + " ORDER BY p.created_at DESC", p, (rs, i) -> productRow(rs, true)));
        return out;
    }

    public Map<String, Object> publicProduct(UUID id, UserPrincipal me) {
        if (settings.isBoutiqueOnHold() && !canPreview(me)) throw new ResourceNotFoundException("Product", "id", id);
        List<Map<String, Object>> found = jdbc.query("""
                SELECT p.*, b.name AS brand_name, b.slug AS brand_slug, b.logo_url AS brand_logo
                FROM shop_products p JOIN shop_brands b ON b.id = p.brand_id
                WHERE p.id = :id AND p.active AND b.active""", Map.of("id", id), (rs, i) -> productRow(rs, true));
        if (found.isEmpty()) throw new ResourceNotFoundException("Product", "id", id);
        return found.get(0);
    }

    public record OrderRequest(UUID productId, Integer quantity, String name, String phone, String city,
                               String address, String note, String option) {}

    /** One choice of a product (a size, a thickness...) with its own price. */
    public record ProductOption(String label, BigDecimal price) {}

    /** The chosen option of a product, or null when the product has none. Throws when one must be chosen. */
    private ProductOption chosenOption(String json, String label) {
        List<ProductOption> options = options(json);
        if (options.isEmpty()) return null;
        String wanted = label == null ? "" : label.trim();
        return options.stream().filter(o -> o.label().equalsIgnoreCase(wanted)).findFirst()
                .orElseThrow(() -> new BadRequestException("Choose an option"));
    }

    private static String withOption(String name, ProductOption option) {
        if (option == null) return name;
        String full = name + " · " + option.label();
        return full.length() > 160 ? full.substring(0, 160) : full;
    }

    @Transactional
    public Map<String, Object> placeOrder(OrderRequest req, UserPrincipal me, String ip) {
        if (req == null || req.productId() == null) throw new BadRequestException("Choose a product");
        if (settings.isBoutiqueOnHold() && !canPreview(me)) throw new BadRequestException("The boutique opens soon");
        Integer recent = jdbc.queryForObject("""
                SELECT COUNT(*) FROM shop_orders WHERE ip_address = :ip AND source = 'WEB'
                  AND created_at > NOW() - INTERVAL '1 hour'""", Map.of("ip", ip == null ? "" : ip), Integer.class);
        if (recent != null && recent >= ORDERS_PER_IP_PER_HOUR) {
            throw new BadRequestException("Too many orders in a short time. Please try again later or call the brand.");
        }
        List<Map<String, Object>> found = jdbc.queryForList("""
                SELECT p.id, p.brand_id, p.name, p.reference, p.price, p.sale_mode, p.options
                FROM shop_products p JOIN shop_brands b ON b.id = p.brand_id
                WHERE p.id = :id AND p.active AND b.active""", Map.of("id", req.productId()));
        if (found.isEmpty()) throw new BadRequestException("This product is no longer available");
        Map<String, Object> prod = found.get(0);
        ProductOption option = chosenOption((String) prod.get("options"), req.option());
        Customer c = customer(req.name(), req.phone(), req.city(), req.address(), req.note());
        int qty = quantity(req.quantity());
        return insertOrder((UUID) prod.get("brand_id"), (UUID) prod.get("id"), withOption((String) prod.get("name"), option),
                (String) prod.get("reference"), option != null ? option.price() : (BigDecimal) prod.get("price"), qty, (String) prod.get("sale_mode"),
                c, "WEB", me == null || me.getRole() != UserRole.STUDENT && me.getRole() != UserRole.INSTRUCTOR ? null : me.getId(),
                null, ip, true, null);
    }

    // ══ Basket checkout ══════════════════════════════════════════════════════

    public record CheckoutItem(UUID productId, Integer quantity, String option) {}

    public record CheckoutRequest(List<CheckoutItem> items, String name, String phone, String city,
                                  String address, String note) {}

    /** One line of a basket order, as stored in shop_orders.items and shown to the brand. */
    public record OrderLine(UUID productId, String name, String reference, BigDecimal unitPrice, int quantity, BigDecimal total) {}

    private static final int MAX_BASKET_LINES = 20;
    private static final int MAX_BASKET_UNITS = 99;

    /**
     * The whole basket in one go. The products are grouped by brand and by sale mode (cash on
     * delivery / reservation), since each brand handles its own orders and a reservation is
     * accepted separately: a basket of one brand's COD products is ONE order with one reference.
     */
    @Transactional
    public List<Map<String, Object>> checkout(CheckoutRequest req, UserPrincipal me, String ip) {
        if (req == null || req.items() == null || req.items().isEmpty()) throw new BadRequestException("Your basket is empty");
        if (req.items().size() > MAX_BASKET_LINES) throw new BadRequestException("Twenty products at most per order");
        if (settings.isBoutiqueOnHold() && !canPreview(me)) throw new BadRequestException("The boutique opens soon");
        Integer recent = jdbc.queryForObject("""
                SELECT COUNT(*) FROM shop_orders WHERE ip_address = :ip AND source = 'WEB'
                  AND created_at > NOW() - INTERVAL '1 hour'""", Map.of("ip", ip == null ? "" : ip), Integer.class);
        if (recent != null && recent >= ORDERS_PER_IP_PER_HOUR) {
            throw new BadRequestException("Too many orders in a short time. Please try again later or call the brand.");
        }
        Customer c = customer(req.name(), req.phone(), req.city(), req.address(), req.note());

        // Same product and option twice in the basket = one line with the quantities added.
        Map<String, Integer> wanted = new LinkedHashMap<>();
        Map<String, CheckoutItem> itemOf = new HashMap<>();
        for (CheckoutItem it : req.items()) {
            if (it == null || it.productId() == null) throw new BadRequestException("Choose a product");
            String key = it.productId() + "|" + (it.option() == null ? "" : it.option().trim().toLowerCase());
            wanted.merge(key, quantity(it.quantity()), Integer::sum);
            itemOf.putIfAbsent(key, it);
        }
        int units = wanted.values().stream().mapToInt(Integer::intValue).sum();
        if (units > MAX_BASKET_UNITS) throw new BadRequestException("Ninety-nine items at most per order");

        // brand + mode -> lines, in basket order
        Map<String, List<OrderLine>> groups = new LinkedHashMap<>();
        Map<String, UUID> brandOfGroup = new HashMap<>();
        for (Map.Entry<String, Integer> e : wanted.entrySet()) {
            CheckoutItem it = itemOf.get(e.getKey());
            List<Map<String, Object>> found = jdbc.queryForList("""
                    SELECT p.id, p.brand_id, p.name, p.reference, p.price, p.sale_mode, p.options
                    FROM shop_products p JOIN shop_brands b ON b.id = p.brand_id
                    WHERE p.id = :id AND p.active AND b.active""", Map.of("id", it.productId()));
            if (found.isEmpty()) throw new BadRequestException("A product in your basket is no longer available. Remove it and try again.");
            Map<String, Object> prod = found.get(0);
            ProductOption option = chosenOption((String) prod.get("options"), it.option());
            BigDecimal unit = option != null ? option.price() : (BigDecimal) prod.get("price");
            int qty = e.getValue();
            OrderLine line = new OrderLine((UUID) prod.get("id"), withOption((String) prod.get("name"), option),
                    (String) prod.get("reference"), unit, qty,
                    unit.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP));
            String group = prod.get("brand_id") + "|" + prod.get("sale_mode");
            groups.computeIfAbsent(group, k -> new ArrayList<>()).add(line);
            brandOfGroup.put(group, (UUID) prod.get("brand_id"));
        }

        UUID member = me == null || me.getRole() != UserRole.STUDENT && me.getRole() != UserRole.INSTRUCTOR ? null : me.getId();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, List<OrderLine>> g : groups.entrySet()) {
            List<OrderLine> lines = g.getValue();
            String mode = g.getKey().substring(g.getKey().indexOf('|') + 1);
            Map<String, Object> o;
            if (lines.size() == 1) {
                OrderLine l = lines.get(0);
                o = insertOrder(brandOfGroup.get(g.getKey()), l.productId(), l.name(), l.reference(), l.unitPrice(),
                        l.quantity(), mode, c, "WEB", member, null, ip, true, null);
            } else {
                BigDecimal total = lines.stream().map(OrderLine::total).reduce(BigDecimal.ZERO, BigDecimal::add);
                int qty = lines.stream().mapToInt(OrderLine::quantity).sum();
                String json;
                try { json = mapper.writeValueAsString(lines); } catch (IOException ex) { throw new BadRequestException("Your order could not be saved"); }
                // product_name holds a readable summary (search, notices); the lines are in items.
                o = insertOrder(brandOfGroup.get(g.getKey()), null, summary(lines), null, total, qty, mode, c, "WEB",
                        member, null, ip, true, json);
            }
            Map<String, Object> brand = requireBrand(brandOfGroup.get(g.getKey()));
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("ref", o.get("ref"));
            r.put("mode", o.get("mode"));
            r.put("total", o.get("total"));
            r.put("brandName", brand.get("name"));
            out.add(r);
        }
        return out;
    }

    /** "Wafer Paper · 0.3 mm × 2 + Cake Paper × 1", cut to fit the 160-character column. */
    private static String summary(List<OrderLine> lines) {
        StringBuilder s = new StringBuilder();
        for (OrderLine l : lines) {
            if (s.length() > 0) s.append(" + ");
            s.append(l.name()).append(" × ").append(l.quantity());
        }
        return s.length() > 160 ? s.substring(0, 159) + "…" : s.toString();
    }

    // ══ Brand space ══════════════════════════════════════════════════════════

    /** The brand this login manages; the admin names one with brandId. */
    public UUID brandOf(UserPrincipal me, UUID brandId) {
        if (me == null) throw new AccessDeniedException("Sign in");
        if (me.getRole() == UserRole.ADMIN) {
            if (brandId != null) {
                requireBrand(brandId);
                return brandId;
            }
            List<UUID> first = jdbc.queryForList("SELECT id FROM shop_brands ORDER BY sort_order, created_at LIMIT 1", Map.of(), UUID.class);
            if (first.isEmpty()) throw new BadRequestException("Add a brand first");
            return first.get(0);
        }
        if (me.getRole() != UserRole.BRAND) throw new AccessDeniedException("Brand accounts only");
        List<UUID> mine = jdbc.queryForList("SELECT brand_id FROM shop_brand_accounts WHERE user_id = :u",
                Map.of("u", me.getId()), UUID.class);
        if (mine.isEmpty()) throw new AccessDeniedException("This login is not linked to a brand");
        return mine.get(0);
    }

    public Map<String, Object> brandOverview(UUID brandId) {
        Map<String, Object> out = new LinkedHashMap<>(requireBrand(brandId));
        Map<String, Object> counts = new LinkedHashMap<>();
        jdbc.query("""
                SELECT sale_mode, status, COUNT(*) AS n FROM shop_orders WHERE brand_id = :b GROUP BY sale_mode, status""",
                Map.of("b", brandId), rs -> {
                    counts.put(rs.getString("sale_mode") + "_" + rs.getString("status"), rs.getInt("n"));
                });
        out.put("counts", counts);
        out.put("products", jdbc.queryForObject("SELECT COUNT(*) FROM shop_products WHERE brand_id = :b", Map.of("b", brandId), Integer.class));
        out.put("onHold", settings.isBoutiqueOnHold());
        return out;
    }

    public Map<String, Object> orders(UUID brandId, String mode, String status, String search, int page, int size) {
        size = Math.max(1, Math.min(size, 100));
        page = Math.max(0, page);
        MapSqlParameterSource p = new MapSqlParameterSource("b", brandId);
        StringBuilder where = new StringBuilder("brand_id = :b");
        if (mode != null && MODES.contains(mode.toUpperCase())) { where.append(" AND sale_mode = :m"); p.addValue("m", mode.toUpperCase()); }
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            if ("OPEN".equalsIgnoreCase(status)) where.append(" AND status IN ('NEW','CONFIRMED')");
            else if (STATUSES.contains(status.toUpperCase())) { where.append(" AND status = :s"); p.addValue("s", status.toUpperCase()); }
        }
        if (search != null && !search.isBlank()) {
            where.append(" AND (ref ILIKE :q OR customer_name ILIKE :q OR customer_phone ILIKE :q OR product_name ILIKE :q OR customer_city ILIKE :q)");
            p.addValue("q", "%" + search.trim() + "%");
        }
        Integer total = jdbc.queryForObject("SELECT COUNT(*) FROM shop_orders WHERE " + where, p, Integer.class);
        p.addValue("limit", size).addValue("offset", page * size);
        List<Map<String, Object>> content = jdbc.query("SELECT * FROM shop_orders WHERE " + where
                + " ORDER BY (status = 'NEW') DESC, created_at DESC LIMIT :limit OFFSET :offset", p, (rs, i) -> orderRow(rs));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("content", content);
        out.put("totalElements", total == null ? 0 : total);
        out.put("page", page);
        out.put("size", size);
        return out;
    }

    @Transactional
    public Map<String, Object> setStatus(UUID brandId, UUID orderId, String status) {
        String next = status == null ? "" : status.trim().toUpperCase();
        if (!STATUSES.contains(next) || "NEW".equals(next)) throw new BadRequestException("Unknown status");
        List<Map<String, Object>> found = jdbc.queryForList(
                "SELECT status, sale_mode, user_id, ref, product_name FROM shop_orders WHERE id = :id AND brand_id = :b",
                Map.of("id", orderId, "b", brandId));
        if (found.isEmpty()) throw new ResourceNotFoundException("Order", "id", orderId);
        Map<String, Object> o = found.get(0);
        String current = (String) o.get("status");
        boolean reservation = "RESERVATION".equals(o.get("sale_mode"));
        boolean allowed = switch (current) {
            case "NEW" -> next.equals("CONFIRMED") || next.equals("CANCELLED") || (reservation && next.equals("REFUSED"));
            case "CONFIRMED" -> next.equals("DELIVERED") || next.equals("CANCELLED");
            // A mistake can be undone: a closed order goes back to confirmed.
            case "DELIVERED", "CANCELLED", "REFUSED" -> next.equals("CONFIRMED");
            default -> false;
        };
        if (!allowed) throw new BadRequestException("This order cannot go from " + current + " to " + next);
        jdbc.update("UPDATE shop_orders SET status = :s, updated_at = NOW() WHERE id = :id",
                Map.of("s", next, "id", orderId));
        notifyCustomer((UUID) o.get("user_id"), (String) o.get("ref"), (String) o.get("product_name"), next, reservation);
        return orderById(orderId);
    }

    public record ManualOrderRequest(UUID productId, String productName, BigDecimal unitPrice, Integer quantity,
                                     String mode, String name, String phone, String city, String address, String note,
                                     String option) {}

    /** An order the brand took by phone, Instagram or in person. */
    @Transactional
    public Map<String, Object> manualOrder(UUID brandId, ManualOrderRequest req, UUID createdBy) {
        if (req == null) throw new BadRequestException("Nothing to save");
        String name; String reference = null; BigDecimal price; String mode;
        if (req.productId() != null) {
            List<Map<String, Object>> found = jdbc.queryForList(
                    "SELECT name, reference, price, sale_mode, options FROM shop_products WHERE id = :id AND brand_id = :b",
                    Map.of("id", req.productId(), "b", brandId));
            if (found.isEmpty()) throw new BadRequestException("This product is not one of yours");
            Map<String, Object> p = found.get(0);
            ProductOption option = chosenOption((String) p.get("options"), req.option());
            name = withOption((String) p.get("name"), option);
            reference = (String) p.get("reference");
            price = req.unitPrice() != null ? req.unitPrice() : option != null ? option.price() : (BigDecimal) p.get("price");
            mode = req.mode() != null && MODES.contains(req.mode().toUpperCase()) ? req.mode().toUpperCase() : (String) p.get("sale_mode");
        } else {
            name = text(req.productName(), "Product", 2, 160);
            if (req.unitPrice() == null) throw new BadRequestException("Price is required");
            price = req.unitPrice();
            mode = req.mode() != null && MODES.contains(req.mode().toUpperCase()) ? req.mode().toUpperCase() : "COD";
        }
        price = price(price);
        Customer c = customer(req.name(), req.phone(), req.city(), req.address(), req.note());
        return insertOrder(brandId, req.productId(), name, reference, price, quantity(req.quantity()), mode, c,
                "MANUAL", null, createdBy, null, false, null);
    }

    public List<Map<String, Object>> brandProducts(UUID brandId) {
        return jdbc.query("SELECT p.*, (SELECT COUNT(*) FROM shop_orders o WHERE o.product_id = p.id) AS order_count "
                        + "FROM shop_products p WHERE p.brand_id = :b ORDER BY p.created_at DESC",
                Map.of("b", brandId), (rs, i) -> {
                    Map<String, Object> m = productRow(rs, false);
                    m.put("orderCount", rs.getInt("order_count"));
                    return m;
                });
    }

    public record ProductRequest(String name, String reference, String description, BigDecimal price,
                                 String mode, List<String> images, Boolean active, List<ProductOption> options) {}

    private static final int MAX_OPTIONS = 10;

    @Transactional
    public Map<String, Object> saveProduct(UUID brandId, UUID productId, ProductRequest req) {
        if (req == null) throw new BadRequestException("Nothing to save");
        String name = text(req.name(), "Name", 2, 160);
        String reference = optional(req.reference(), 80);
        String description = text(req.description(), "Description", 5, 4000);
        // Options: none, or two and more, each with a label and its own price. The product price is then the lowest one.
        List<ProductOption> options = new ArrayList<>();
        Set<String> labels = new HashSet<>();
        for (ProductOption o : req.options() == null ? List.<ProductOption>of() : req.options()) {
            if (o == null || (o.label() == null || o.label().isBlank()) && o.price() == null) continue;
            String label = text(o.label(), "Option name", 1, 40);
            if (!labels.add(label.toLowerCase())) throw new BadRequestException("Two options have the same name");
            options.add(new ProductOption(label, price(o.price())));
        }
        if (options.size() == 1) throw new BadRequestException("Add at least two options, or none");
        if (options.size() > MAX_OPTIONS) throw new BadRequestException("Ten options at most");
        BigDecimal price = options.isEmpty() ? price(req.price())
                : options.stream().map(ProductOption::price).min(BigDecimal::compareTo).orElseThrow();
        String optionsJson;
        try { optionsJson = mapper.writeValueAsString(options); } catch (IOException e) { throw new BadRequestException("Options could not be saved"); }
        String mode = req.mode() == null ? "" : req.mode().trim().toUpperCase();
        if (!MODES.contains(mode)) throw new BadRequestException("Choose cash on delivery or reservation");
        List<String> images = req.images() == null ? List.of() : req.images().stream()
                .filter(Objects::nonNull).map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();
        if (images.isEmpty()) throw new BadRequestException("Add at least one picture");
        if (images.size() > MAX_IMAGES) throw new BadRequestException("Five pictures at most");
        if (images.stream().anyMatch(u -> !u.contains("/files/boutique/"))) throw new BadRequestException("Upload the pictures here");
        String json;
        try { json = mapper.writeValueAsString(images); } catch (IOException e) { throw new BadRequestException("Pictures could not be saved"); }
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("b", brandId).addValue("name", name).addValue("ref", reference)
                .addValue("desc", description).addValue("price", price).addValue("mode", mode)
                .addValue("img", json).addValue("active", req.active() == null || req.active())
                .addValue("opts", optionsJson);
        UUID id;
        if (productId == null) {
            id = UUID.randomUUID();
            p.addValue("id", id);
            jdbc.update("""
                    INSERT INTO shop_products (id, brand_id, name, reference, description, price, sale_mode, images, active, options)
                    VALUES (:id, :b, :name, :ref, :desc, :price, :mode, :img, :active, :opts)""", p);
        } else {
            id = productId;
            p.addValue("id", id);
            int n = jdbc.update("""
                    UPDATE shop_products SET name = :name, reference = :ref, description = :desc, price = :price,
                      sale_mode = :mode, images = :img, active = :active, options = :opts, updated_at = NOW()
                    WHERE id = :id AND brand_id = :b""", p);
            if (n == 0) throw new ResourceNotFoundException("Product", "id", productId);
        }
        return jdbc.query("SELECT p.*, 0 AS order_count FROM shop_products p WHERE p.id = :id", Map.of("id", id),
                (rs, i) -> productRow(rs, false)).get(0);
    }

    @Transactional
    public void deleteProduct(UUID brandId, UUID productId) {
        // Orders keep their own copy of the product name and price.
        int n = jdbc.update("DELETE FROM shop_products WHERE id = :id AND brand_id = :b", Map.of("id", productId, "b", brandId));
        if (n == 0) throw new ResourceNotFoundException("Product", "id", productId);
    }

    /** Pictures arrive already compressed to 1 MB or less by the page; the server only checks them. */
    public String uploadImage(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new BadRequestException("The picture is empty");
        if (file.getSize() > MAX_IMAGE_BYTES) throw new BadRequestException("The picture is larger than 1 MB");
        byte[] bytes;
        try { bytes = file.getBytes(); } catch (IOException e) { throw new BadRequestException("The picture could not be read"); }
        String ext = imageType(bytes);
        if (ext == null) throw new BadRequestException("Use a JPG, PNG or WebP picture");
        return files.getFileUrl(files.storeBytes(bytes, "boutique", ext));
    }

    // ══ Admin ════════════════════════════════════════════════════════════════

    public List<Map<String, Object>> adminBrands() {
        List<Map<String, Object>> brands = jdbc.query("""
                SELECT b.*,
                  (SELECT COUNT(*) FROM shop_products p WHERE p.brand_id = b.id) AS product_count,
                  (SELECT COUNT(*) FROM shop_orders o WHERE o.brand_id = b.id AND o.status = 'NEW') AS new_count,
                  (SELECT COUNT(*) FROM shop_orders o WHERE o.brand_id = b.id) AS order_count
                FROM shop_brands b ORDER BY b.sort_order, b.created_at""", Map.of(), (rs, i) -> {
            Map<String, Object> m = brandRow(rs, true);
            m.put("productCount", rs.getInt("product_count"));
            m.put("newCount", rs.getInt("new_count"));
            m.put("orderCount", rs.getInt("order_count"));
            return m;
        });
        Map<Object, List<Map<String, Object>>> accounts = new HashMap<>();
        jdbc.query("""
                SELECT a.brand_id, u.id, u.full_name, u.email FROM shop_brand_accounts a JOIN users u ON u.id = a.user_id
                ORDER BY a.created_at""", Map.of(), rs -> {
            Map<String, Object> a = new LinkedHashMap<>();
            a.put("userId", rs.getObject("id"));
            a.put("name", rs.getString("full_name"));
            a.put("email", rs.getString("email"));
            accounts.computeIfAbsent(rs.getObject("brand_id"), k -> new ArrayList<>()).add(a);
        });
        brands.forEach(b -> b.put("accounts", accounts.getOrDefault(b.get("id"), List.of())));
        return brands;
    }

    public record BrandRequest(String name, String tagline, String email, String phone, String logoUrl,
                               Boolean active, Integer sortOrder) {}

    @Transactional
    public Map<String, Object> saveBrand(UUID brandId, BrandRequest req) {
        if (req == null) throw new BadRequestException("Nothing to save");
        String name = text(req.name(), "Brand name", 2, 120);
        String email = optional(req.email(), 255);
        if (email != null && !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) throw new BadRequestException("Check the email address");
        String logo = optional(req.logoUrl(), 500);
        if (logo != null && !logo.contains("/files/boutique/")) throw new BadRequestException("Upload the logo here");
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("name", name).addValue("tagline", optional(req.tagline(), 300))
                .addValue("email", email == null ? null : email.toLowerCase())
                .addValue("phone", optional(req.phone(), 40)).addValue("logo", logo)
                .addValue("active", req.active() == null || req.active())
                .addValue("sort", req.sortOrder() == null ? 0 : req.sortOrder());
        UUID id = brandId;
        if (id == null) {
            id = UUID.randomUUID();
            p.addValue("id", id).addValue("slug", uniqueSlug(name));
            jdbc.update("""
                    INSERT INTO shop_brands (id, name, slug, logo_url, tagline, email, phone, active, sort_order)
                    VALUES (:id, :name, :slug, :logo, :tagline, :email, :phone, :active, :sort)""", p);
        } else {
            p.addValue("id", id);
            int n = jdbc.update("""
                    UPDATE shop_brands SET name = :name, logo_url = :logo, tagline = :tagline, email = :email,
                      phone = :phone, active = :active, sort_order = :sort, updated_at = NOW() WHERE id = :id""", p);
            if (n == 0) throw new ResourceNotFoundException("Brand", "id", brandId);
        }
        return requireBrand(id);
    }

    public record AccountRequest(String fullName, String email) {}

    /** Creates a BRAND login (its password is emailed, as for every account the admin creates). */
    @Transactional
    public Map<String, Object> addAccount(UUID brandId, AccountRequest req) {
        requireBrand(brandId);
        if (req == null) throw new BadRequestException("Nothing to save");
        String email = req.email() == null ? "" : req.email().trim().toLowerCase();
        Optional<User> existing = userRepository.findByEmail(email);
        UUID userId;
        if (existing.isPresent()) {
            User u = existing.get();
            if (u.getRole() == UserRole.ADMIN) throw new BadRequestException("An admin account cannot be a brand login");
            if (u.getRole() != UserRole.BRAND) {
                throw new BadRequestException("This email already has a member account. Use another email for the brand login.");
            }
            userId = u.getId();
        } else {
            AdminCreateUserRequest create = new AdminCreateUserRequest();
            create.setFullName(text(req.fullName(), "Name", 2, 120));
            create.setEmail(email);
            create.setRole(UserRole.BRAND);
            UserResponse created = userService.adminCreateUser(create);
            userId = created.getId();
            // The user is saved through JPA; write it to the database now so the plain SQL link below can see it.
            userRepository.flush();
        }
        jdbc.update("""
                INSERT INTO shop_brand_accounts (user_id, brand_id) VALUES (:u, :b)
                ON CONFLICT (user_id) DO UPDATE SET brand_id = EXCLUDED.brand_id""", Map.of("u", userId, "b", brandId));
        log.info("Brand login {} linked to brand {}", email, brandId);
        return Map.of("userId", userId, "email", email);
    }

    @Transactional
    public void removeAccount(UUID brandId, UUID userId) {
        int n = jdbc.update("DELETE FROM shop_brand_accounts WHERE user_id = :u AND brand_id = :b", Map.of("u", userId, "b", brandId));
        if (n == 0) throw new ResourceNotFoundException("Brand login", "id", userId);
        // The login can no longer open any brand space; it stays an ordinary member account.
        jdbc.update("UPDATE users SET role = 'STUDENT' WHERE id = :u AND role = 'BRAND'", Map.of("u", userId));
    }

    // ══ Internals ════════════════════════════════════════════════════════════

    private record Customer(String name, String phone, String city, String address, String note) {}

    private Customer customer(String name, String phone, String city, String address, String note) {
        String digits = phone == null ? "" : phone.replaceAll("[^0-9+]", "");
        if (digits.replace("+", "").length() < 9 || digits.replace("+", "").length() > 15) {
            throw new BadRequestException("Check the phone number");
        }
        return new Customer(text(name, "Name", 2, 120), digits, text(city, "City", 2, 80),
                text(address, "Address", 5, 400), optional(note, 600));
    }

    private Map<String, Object> insertOrder(UUID brandId, UUID productId, String productName, String reference,
                                            BigDecimal unitPrice, int qty, String mode, Customer c, String source,
                                            UUID userId, UUID createdBy, String ip, boolean alert, String itemsJson) {
        UUID id = UUID.randomUUID();
        String ref = newRef();
        // A basket order of several products (itemsJson set) passes its whole total as unitPrice:
        // qty is then the number of items, not a multiplier.
        BigDecimal total = (itemsJson != null ? unitPrice : unitPrice.multiply(BigDecimal.valueOf(qty))).setScale(2, RoundingMode.HALF_UP);
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("id", id).addValue("ref", ref).addValue("b", brandId).addValue("pid", productId)
                .addValue("pname", productName).addValue("pref", reference).addValue("price", unitPrice)
                .addValue("qty", qty).addValue("total", total).addValue("mode", mode)
                .addValue("name", c.name()).addValue("phone", c.phone()).addValue("city", c.city())
                .addValue("address", c.address()).addValue("note", c.note()).addValue("source", source)
                .addValue("items", itemsJson, java.sql.Types.VARCHAR).addValue("uid", userId).addValue("by", createdBy).addValue("ip", ip == null ? null : ip.length() > 64 ? ip.substring(0, 64) : ip)
                // A manual order was already agreed with the customer.
                .addValue("status", "MANUAL".equals(source) ? "CONFIRMED" : "NEW");
        jdbc.update("""
                INSERT INTO shop_orders (id, ref, brand_id, product_id, product_name, product_reference, unit_price, quantity,
                  total, sale_mode, status, customer_name, customer_phone, customer_city, customer_address, note, source,
                  user_id, created_by, ip_address, items)
                VALUES (:id, :ref, :b, :pid, :pname, :pref, :price, :qty, :total, :mode, :status, :name, :phone, :city,
                  :address, :note, :source, :uid, :by, :ip, CAST(:items AS JSONB))""", p);
        if (alert) alertBrand(brandId, ref, "RESERVATION".equals(mode), productName, qty, total, c);
        Map<String, Object> out = new LinkedHashMap<>(orderById(id));
        return out;
    }

    private void alertBrand(UUID brandId, String ref, boolean reservation, String product, int qty, BigDecimal total, Customer c) {
        Map<String, Object> brand = requireBrand(brandId);
        String brandName = (String) brand.get("name");
        String totalText = total.stripTrailingZeros().toPlainString() + " DH";
        Set<String> emailed = new HashSet<>();
        List<UUID> logins = jdbc.queryForList("SELECT user_id FROM shop_brand_accounts WHERE brand_id = :b", Map.of("b", brandId), UUID.class);
        for (UUID uid : logins) {
            userRepository.findById(uid).ifPresent(u -> {
                try {
                    notificationService.notify(u,
                            (reservation ? "New reservation " : "New order ") + ref,
                            c.name() + " · " + product + " × " + qty + " · " + totalText,
                            (reservation ? "حجز جديد " : "طلب جديد ") + ref,
                            c.name() + " · " + product + " × " + qty + " · " + totalText,
                            NotificationType.SYSTEM, "/brand/space", "shop-order-" + ref, true);
                } catch (Exception e) {
                    log.warn("Could not notify brand login {}: {}", u.getEmail(), e.toString());
                }
                if (emailed.add(u.getEmail().toLowerCase())) {
                    emailService.sendShopOrderAlert(u.getEmail(), u.getFullName(), brandName, ref, reservation, product, qty,
                            totalText, c.name(), c.phone(), c.city(), c.address(), c.note());
                }
            });
        }
        String brandEmail = (String) brand.get("email");
        if (brandEmail != null && !brandEmail.isBlank() && emailed.add(brandEmail.toLowerCase())) {
            emailService.sendShopOrderAlert(brandEmail, brandName, brandName, ref, reservation, product, qty,
                    totalText, c.name(), c.phone(), c.city(), c.address(), c.note());
        }
    }

    /** Members who ordered while signed in hear when the brand confirms, refuses or delivers. */
    private void notifyCustomer(UUID userId, String ref, String product, String status, boolean reservation) {
        if (userId == null) return;
        String en, ar;
        switch (status) {
            case "CONFIRMED" -> {
                en = reservation ? "Your reservation " + ref + " is accepted. Delivery within 1 to 5 working days, paid on delivery."
                                 : "Your order " + ref + " is confirmed. Delivery within 1 to 5 working days, paid on delivery.";
                ar = reservation ? "تم قبول حجزكم " + ref + ". التسليم خلال 1 إلى 5 أيام عمل، والدفع عند الاستلام."
                                 : "تم تأكيد طلبكم " + ref + ". التسليم خلال 1 إلى 5 أيام عمل، والدفع عند الاستلام.";
            }
            case "REFUSED" -> {
                en = "Your reservation " + ref + " could not be accepted by the brand.";
                ar = "لم تتمكن العلامة من قبول حجزكم " + ref + ".";
            }
            case "DELIVERED" -> {
                en = "Your order " + ref + " is delivered. Enjoy!";
                ar = "تم تسليم طلبكم " + ref + ". بالهناء!";
            }
            case "CANCELLED" -> {
                en = "Your order " + ref + " was cancelled.";
                ar = "تم إلغاء طلبكم " + ref + ".";
            }
            default -> { return; }
        }
        userRepository.findById(userId).ifPresent(u -> {
            try {
                notificationService.notify(u, product, en, product, ar, NotificationType.SYSTEM, "/boutique",
                        "shop-status-" + ref + "-" + status, true);
            } catch (Exception e) {
                log.warn("Could not notify customer of {}: {}", ref, e.toString());
            }
        });
    }

    private Map<String, Object> orderById(UUID id) {
        return jdbc.query("SELECT * FROM shop_orders WHERE id = :id", Map.of("id", id), (rs, i) -> orderRow(rs)).get(0);
    }

    private Map<String, Object> requireBrand(UUID id) {
        List<Map<String, Object>> found = jdbc.query("SELECT * FROM shop_brands WHERE id = :id", Map.of("id", id),
                (rs, i) -> brandRow(rs, true));
        if (found.isEmpty()) throw new ResourceNotFoundException("Brand", "id", id);
        return found.get(0);
    }

    private String newRef() {
        for (int i = 0; i < 20; i++) {
            String ref = "SLB-" + (100000 + RANDOM.nextInt(900000));
            Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM shop_orders WHERE ref = :r", Map.of("r", ref), Integer.class);
            if (n == null || n == 0) return ref;
        }
        return "SLB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private String uniqueSlug(String name) {
        String base = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (base.isBlank()) base = "brand";
        if (base.length() > 120) base = base.substring(0, 120);
        String slug = base;
        for (int i = 2; ; i++) {
            Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM shop_brands WHERE slug = :s", Map.of("s", slug), Integer.class);
            if (n == null || n == 0) return slug;
            slug = base + "-" + i;
        }
    }

    private static int quantity(Integer q) {
        int qty = q == null ? 1 : q;
        if (qty < 1 || qty > 99) throw new BadRequestException("Quantity must be between 1 and 99");
        return qty;
    }

    private static BigDecimal price(BigDecimal price) {
        if (price == null || price.signum() < 0 || price.compareTo(BigDecimal.valueOf(1_000_000)) > 0) {
            throw new BadRequestException("Check the price");
        }
        return price.setScale(2, RoundingMode.HALF_UP);
    }

    private static String text(String v, String label, int min, int max) {
        String s = v == null ? "" : v.trim();
        if (s.length() < min) throw new BadRequestException(label + " is required");
        if (s.length() > max) throw new BadRequestException(label + " is too long (" + max + " characters at most)");
        return s;
    }

    private static String optional(String v, int max) {
        if (v == null || v.isBlank()) return null;
        String s = v.trim();
        if (s.length() > max) throw new BadRequestException("A field is too long (" + max + " characters at most)");
        return s;
    }

    /** JPG, PNG or WebP by their first bytes, whatever the file name says. */
    private static String imageType(byte[] b) {
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "jpg";
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "png";
        if (b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "webp";
        return null;
    }

    private List<String> images(String json) {
        try {
            return json == null ? List.of() : mapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (IOException e) {
            return List.of();
        }
    }

    private List<OrderLine> lines(String json) {
        try {
            return mapper.readValue(json, new TypeReference<List<OrderLine>>() {});
        } catch (IOException e) {
            return null;
        }
    }

    private List<ProductOption> options(String json) {
        try {
            return json == null || json.isBlank() ? List.of() : mapper.readValue(json, new TypeReference<List<ProductOption>>() {});
        } catch (IOException e) {
            return List.of();
        }
    }

    private static String iso(Timestamp t) {
        return t == null ? null : t.toLocalDateTime().toString();
    }

    private Map<String, Object> brandRow(ResultSet rs, boolean full) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getObject("id"));
        m.put("name", rs.getString("name"));
        m.put("slug", rs.getString("slug"));
        m.put("logoUrl", rs.getString("logo_url"));
        m.put("tagline", rs.getString("tagline"));
        if (full) {
            m.put("email", rs.getString("email"));
            m.put("phone", rs.getString("phone"));
            m.put("active", rs.getBoolean("active"));
            m.put("sortOrder", rs.getInt("sort_order"));
        }
        return m;
    }

    private Map<String, Object> productRow(ResultSet rs, boolean withBrand) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getObject("id"));
        m.put("brandId", rs.getObject("brand_id"));
        m.put("name", rs.getString("name"));
        m.put("reference", rs.getString("reference"));
        m.put("description", rs.getString("description"));
        m.put("price", rs.getBigDecimal("price"));
        m.put("mode", rs.getString("sale_mode"));
        m.put("images", images(rs.getString("images")));
        m.put("options", options(rs.getString("options")));
        m.put("active", rs.getBoolean("active"));
        m.put("createdAt", iso(rs.getTimestamp("created_at")));
        if (withBrand) {
            // Shop pages: name and description in the visitor's language.
            m.put("name", TranslationSupport.localize(rs.getString("name")));
            m.put("description", TranslationSupport.localize(rs.getString("description")));
            m.put("brandName", rs.getString("brand_name"));
            m.put("brandSlug", rs.getString("brand_slug"));
            m.put("brandLogo", rs.getString("brand_logo"));
        }
        return m;
    }

    private Map<String, Object> orderRow(ResultSet rs) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getObject("id"));
        m.put("ref", rs.getString("ref"));
        m.put("productId", rs.getObject("product_id"));
        m.put("productName", rs.getString("product_name"));
        m.put("productReference", rs.getString("product_reference"));
        m.put("unitPrice", rs.getBigDecimal("unit_price"));
        m.put("quantity", rs.getInt("quantity"));
        m.put("total", rs.getBigDecimal("total"));
        m.put("mode", rs.getString("sale_mode"));
        m.put("status", rs.getString("status"));
        m.put("customerName", rs.getString("customer_name"));
        m.put("customerPhone", rs.getString("customer_phone"));
        m.put("customerCity", rs.getString("customer_city"));
        m.put("customerAddress", rs.getString("customer_address"));
        m.put("note", rs.getString("note"));
        m.put("source", rs.getString("source"));
        m.put("member", rs.getObject("user_id") != null);
        // A basket order of several products: its lines (null for a one-product order).
        String items = rs.getString("items");
        m.put("items", items == null ? null : lines(items));
        m.put("createdAt", iso(rs.getTimestamp("created_at")));
        m.put("updatedAt", iso(rs.getTimestamp("updated_at")));
        return m;
    }
}
