package com.academy.monitoring;

import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Super admins: admins whose email is listed in SUPERADMIN_EMAILS on the server.
 * The list lives only in the server settings, so nobody can grant it from the website.
 * They get ROLE_SUPERADMIN on top of ROLE_ADMIN and see the monitoring page.
 */
@Component
public class SuperAdmins {

    private static volatile Set<String> emails = Collections.emptySet();

    public SuperAdmins(@Value("${app.superadmin-emails:}") String list) {
        emails = Arrays.stream(list.split("[,;\s]+"))
                .map(s -> s.trim().toLowerCase(Locale.ROOT))
                .filter(s -> s.contains("@"))
                .collect(Collectors.toUnmodifiableSet());
    }

    public static boolean isSuper(String email, UserRole role) {
        return role == UserRole.ADMIN && email != null && emails.contains(email.trim().toLowerCase(Locale.ROOT));
    }

    public static boolean isSuper(User u) {
        return u != null && isSuper(u.getEmail(), u.getRole());
    }

    public static Set<String> emails() {
        return emails;
    }
}
