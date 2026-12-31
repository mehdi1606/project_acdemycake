package com.academy.service;

import com.academy.entity.AppSetting;
import com.academy.repository.AppSettingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;

/**
 * Dynamic, admin-editable platform settings backed by the {@code app_settings} table.
 *
 * Subscription prices are read from here so the admin can change them live (no
 * redeploy). If a row is missing the value falls back to the application.yml
 * default, so the platform behaves correctly even before the seed migration runs.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SettingsService {

    public static final String KEY_MONTHLY_PRICE = "subscription.monthly_price";
    public static final String KEY_YEARLY_PRICE  = "subscription.yearly_price";
    /** The 6-month plan (no offer, no scheduled change). */
    public static final String KEY_SEMIANNUAL_PRICE = "subscription.semiannual_price";
    public static final BigDecimal DEFAULT_SEMIANNUAL_PRICE = new BigDecimal("1299");
    /**
     * A scheduled change of the normal Annual price: from KEY_YEARLY_PRICE_NEXT_AT (ISO date with
     * offset, server clock) the Annual plan costs KEY_YEARLY_PRICE_NEXT. Saving a price in the
     * admin pricing page cancels the schedule.
     */
    public static final String KEY_YEARLY_PRICE_NEXT    = "subscription.yearly_price_next";
    public static final String KEY_YEARLY_PRICE_NEXT_AT = "subscription.yearly_price_next_at";
    /** Academy WhatsApp number used to reserve a place on a LIVE masterclass. */
    public static final String KEY_MASTERCLASS_WHATSAPP = "masterclass.whatsapp_number";

    /**
     * Limited-time offer on the Annual plan (Black Friday, Christmas...): its price and its
     * window (ISO dates with offset, e.g. 2026-11-20T00:00:00+01:00). Only inside the
     * window is the offer price charged; before and after, renewals included, the normal
     * yearly price applies. Decided by the server clock, never the visitor's device.
     */
    public static final String KEY_PROMO_ID        = "promo.id";
    public static final String KEY_PROMO_THEME     = "promo.theme";
    public static final String KEY_PROMO_PRICE     = "promo.yearly_price";
    public static final String KEY_PROMO_STARTS_AT = "promo.starts_at";
    public static final String KEY_PROMO_ENDS_AT   = "promo.ends_at";

    public record YearlyPromo(String id, String theme, BigDecimal price, OffsetDateTime startsAt, OffsetDateTime endsAt) {
        public boolean isActive(OffsetDateTime now) { return !now.isBefore(startsAt) && now.isBefore(endsAt); }
        public boolean isOver(OffsetDateTime now)   { return !now.isBefore(endsAt); }
    }

    private final AppSettingRepository repository;

    // application.yml defaults — used only when the DB row is absent/invalid.
    @Value("${app.subscription.monthly-price}") private BigDecimal defaultMonthlyPrice;
    @Value("${app.subscription.yearly-price}")  private BigDecimal defaultYearlyPrice;
    @Value("${app.subscription.currency}")      private String     currency;

    // ── Reads ─────────────────────────────────────────────────────────────────

    public BigDecimal getSemiannualPrice() {
        return getDecimal(KEY_SEMIANNUAL_PRICE, DEFAULT_SEMIANNUAL_PRICE);
    }

    public BigDecimal getMonthlyPrice() {
        return getDecimal(KEY_MONTHLY_PRICE, defaultMonthlyPrice);
    }

    public BigDecimal getYearlyPrice() {
        return getScheduledYearlyPrice()
                .filter(n -> !OffsetDateTime.now().isBefore(n.from()))
                .map(NextPrice::price)
                .orElseGet(() -> getDecimal(KEY_YEARLY_PRICE, defaultYearlyPrice));
    }

    public record NextPrice(BigDecimal price, OffsetDateTime from) {}

    /** The scheduled normal Annual price (past or future), if its settings are complete and valid. */
    public Optional<NextPrice> getScheduledYearlyPrice() {
        try {
            String price = get(KEY_YEARLY_PRICE_NEXT), at = get(KEY_YEARLY_PRICE_NEXT_AT);
            if (price == null || at == null) return Optional.empty();
            NextPrice n = new NextPrice(new BigDecimal(price.trim()), OffsetDateTime.parse(at.trim()));
            return n.price().signum() > 0 ? Optional.of(n) : Optional.empty();
        } catch (Exception e) {
            log.warn("Scheduled yearly price is invalid, ignoring it: {}", e.getMessage());
            return Optional.empty();
        }
    }

    /** The scheduled Annual price that has not started yet (shown as "from 1 January: ..."). */
    public Optional<NextPrice> getUpcomingYearlyPrice() {
        OffsetDateTime now = OffsetDateTime.now();
        return getScheduledYearlyPrice().filter(n -> now.isBefore(n.from()));
    }

    /** The configured offer (past, running or upcoming), if its settings are complete and valid. */
    public Optional<YearlyPromo> getYearlyPromo() {
        try {
            String id = get(KEY_PROMO_ID), theme = get(KEY_PROMO_THEME), price = get(KEY_PROMO_PRICE),
                   start = get(KEY_PROMO_STARTS_AT), end = get(KEY_PROMO_ENDS_AT);
            if (id == null || price == null || start == null || end == null) return Optional.empty();
            YearlyPromo p = new YearlyPromo(id, theme == null ? "blackfriday" : theme, new BigDecimal(price.trim()),
                    OffsetDateTime.parse(start.trim()), OffsetDateTime.parse(end.trim()));
            if (p.price().signum() <= 0 || !p.endsAt().isAfter(p.startsAt())) return Optional.empty();
            return Optional.of(p);
        } catch (Exception e) {
            log.warn("Offer settings are invalid, ignoring them: {}", e.getMessage());
            return Optional.empty();
        }
    }

    /** The offer running right now, if any. */
    public Optional<YearlyPromo> getActiveYearlyPromo() {
        OffsetDateTime now = OffsetDateTime.now();
        return getYearlyPromo().filter(p -> p.isActive(now));
    }

    /** What the Annual plan costs right now: the offer price inside its window, else the normal price. */
    public BigDecimal getEffectiveYearlyPrice() {
        return getActiveYearlyPromo().map(YearlyPromo::price).orElseGet(this::getYearlyPrice);
    }

    public String getCurrency() {
        return currency;
    }

    /**
     * Digits-only WhatsApp number (country code included), or "" when the admin
     * has not configured one yet. Callers must treat blank as "not available"
     * rather than sending students to an invalid chat.
     */
    public String getMasterclassWhatsappNumber() {
        return repository.findById(KEY_MASTERCLASS_WHATSAPP)
                .map(s -> s.getValue() == null ? "" : s.getValue().replaceAll("[^0-9]", ""))
                .orElse("");
    }

    // ── Platform switches ─────────────────────────────────────────────────────

    public static final String KEY_MAINTENANCE     = "platform.maintenance";
    public static final String KEY_BOUTIQUE_ON_HOLD = "boutique.on_hold";
    /** When on, free accounts may book a seat in a live and watch it, like members. */
    public static final String KEY_LIVES_OPEN_TO_FREE = "lives.open_to_free";
    /** My Business: closed (coming soon + pre-registration) until the admin launches it. */
    public static final String KEY_BUSINESS_LAUNCHED = "business.launched";

    /** Read on every API request by the maintenance gate, so it is kept for a few seconds. */
    private volatile boolean cachedMaintenance;
    private volatile long cachedMaintenanceAt;

    public boolean isMaintenance() {
        long now = System.currentTimeMillis();
        if (now - cachedMaintenanceAt > 5_000) {
            cachedMaintenance = "true".equalsIgnoreCase(get(KEY_MAINTENANCE));
            cachedMaintenanceAt = now;
        }
        return cachedMaintenance;
    }

    /** Until the admin opens it, the boutique only shows the brand boxes and "coming soon". */
    public boolean isBoutiqueOnHold() {
        String v = get(KEY_BOUTIQUE_ON_HOLD);
        return v == null || !"false".equalsIgnoreCase(v.trim());
    }

    /** Lives open to free accounts: on until the admin switches it off. */
    public boolean isLivesOpenToFree() {
        String v = get(KEY_LIVES_OPEN_TO_FREE);
        return v == null || !"false".equalsIgnoreCase(v.trim());
    }

    /** My Business is closed until the admin launches it. */
    public boolean isBusinessLaunched() {
        String v = get(KEY_BUSINESS_LAUNCHED);
        return v != null && "true".equalsIgnoreCase(v.trim());
    }

    public static final String KEY_COFFRET_OPEN = "pack.coffret.open";

    /** New Year box orders (/ordern): open until the admin closes them. */
    public boolean isCoffretOpen() {
        String v = get(KEY_COFFRET_OPEN);
        return v == null || !"false".equalsIgnoreCase(v.trim());
    }

    @Transactional
    public void setCoffretOpen(boolean open) {
        upsert(KEY_COFFRET_OPEN, Boolean.toString(open));
        log.info("New Year box orders open={}", open);
    }

    @Transactional
    public void updatePlatformSwitches(Boolean maintenance, Boolean boutiqueOnHold, Boolean livesOpenToFree, Boolean businessLaunched) {
        if (maintenance != null) {
            upsert(KEY_MAINTENANCE, maintenance.toString());
            cachedMaintenance = maintenance;
            cachedMaintenanceAt = System.currentTimeMillis();
        }
        if (boutiqueOnHold != null) upsert(KEY_BOUTIQUE_ON_HOLD, boutiqueOnHold.toString());
        if (livesOpenToFree != null) upsert(KEY_LIVES_OPEN_TO_FREE, livesOpenToFree.toString());
        if (businessLaunched != null) upsert(KEY_BUSINESS_LAUNCHED, businessLaunched.toString());
        log.info("Platform switches updated → maintenance={} boutiqueOnHold={} livesOpenToFree={} businessLaunched={}",
                maintenance, boutiqueOnHold, livesOpenToFree, businessLaunched);
    }

    // ── Tools: Cake Serving Calculator ────────────────────────────────────────

    public static final String KEY_TOOL_HEART_COEF = "tools.cake.heart_coefficient";
    public static final String KEY_TOOL_HEIGHT_REF = "tools.cake.height_reference_cm";
    public static final BigDecimal DEFAULT_HEART_COEF = new BigDecimal("0.67");
    public static final BigDecimal DEFAULT_HEIGHT_REF = new BigDecimal("10.16"); // 4 inches

    /** Share of the bounding rectangle a heart mould fills (approximation; moulds vary). */
    public BigDecimal getCakeHeartCoefficient() {
        return getDecimal(KEY_TOOL_HEART_COEF, DEFAULT_HEART_COEF);
    }

    /** Height (cm) at which a full-height serving counts fully; lower cakes give proportionally less. */
    public BigDecimal getCakeHeightReference() {
        return getDecimal(KEY_TOOL_HEIGHT_REF, DEFAULT_HEIGHT_REF);
    }

    @Transactional
    public void updateCakeCalculator(BigDecimal heartCoefficient, BigDecimal heightReference) {
        if (heartCoefficient != null) {
            if (heartCoefficient.compareTo(new BigDecimal("0.3")) < 0 || heartCoefficient.compareTo(BigDecimal.ONE) > 0) {
                throw new com.academy.exception.BadRequestException("The heart coefficient must be between 0.3 and 1");
            }
            upsert(KEY_TOOL_HEART_COEF, heartCoefficient.stripTrailingZeros().toPlainString());
        }
        if (heightReference != null) {
            if (heightReference.compareTo(new BigDecimal("2")) < 0 || heightReference.compareTo(new BigDecimal("30")) > 0) {
                throw new com.academy.exception.BadRequestException("The reference height must be between 2 and 30 cm");
            }
            upsert(KEY_TOOL_HEIGHT_REF, heightReference.stripTrailingZeros().toPlainString());
        }
        log.info("Cake calculator updated → heartCoefficient={} heightReference={}", heartCoefficient, heightReference);
    }

    // ── Writes ────────────────────────────────────────────────────────────────

    @Transactional
    public void updateSubscriptionPricing(BigDecimal monthlyPrice, BigDecimal yearlyPrice) {
        if (monthlyPrice != null) upsert(KEY_MONTHLY_PRICE, monthlyPrice.toPlainString());
        if (yearlyPrice  != null) {
            upsert(KEY_YEARLY_PRICE,  yearlyPrice.toPlainString());
            // A price saved by hand wins over a scheduled change.
            repository.deleteById(KEY_YEARLY_PRICE_NEXT);
            repository.deleteById(KEY_YEARLY_PRICE_NEXT_AT);
        }
        log.info("Subscription pricing updated → monthly={} yearly={}", monthlyPrice, yearlyPrice);
    }

    /** Store the academy WhatsApp number; non-digits are stripped so wa.me links always work. */
    @Transactional
    public void updateMasterclassWhatsappNumber(String number) {
        String digits = number == null ? "" : number.replaceAll("[^0-9]", "");
        upsert(KEY_MASTERCLASS_WHATSAPP, digits);
        log.info("Masterclass WhatsApp number updated (length={})", digits.length());
    }

    // ── Internals ─────────────────────────────────────────────────────────────

    private String get(String key) {
        return repository.findById(key).map(AppSetting::getValue).filter(v -> !v.isBlank()).orElse(null);
    }

    private BigDecimal getDecimal(String key, BigDecimal fallback) {
        return repository.findById(key)
                .map(s -> {
                    try {
                        return new BigDecimal(s.getValue().trim());
                    } catch (NumberFormatException e) {
                        log.warn("Setting '{}' has a non-numeric value '{}', using default {}", key, s.getValue(), fallback);
                        return fallback;
                    }
                })
                .orElse(fallback);
    }

    private void upsert(String key, String value) {
        AppSetting setting = repository.findById(key)
                .orElseGet(() -> AppSetting.builder().key(key).build());
        setting.setValue(value);
        repository.save(setting);
    }
}
