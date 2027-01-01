package com.academy.service.impl;

import com.academy.dto.request.AdminCreateUserRequest;
import com.academy.dto.request.ChangePasswordRequest;
import com.academy.dto.request.UpdateProfileRequest;
import com.academy.dto.response.PageResponse;
import com.academy.dto.response.UserResponse;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.CourseEnrollmentRepository;
import com.academy.repository.CourseRepository;
import com.academy.repository.UserRepository;
import com.academy.security.UserPrincipal;
import com.academy.service.EmailService;
import com.academy.service.FileStorageService;
import com.academy.service.UserService;
import com.academy.service.avatar.AvatarImageValidator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final BadgeStatsService badgeStatsService;
    private final PasswordEncoder passwordEncoder;
    private final FileStorageService fileStorageService;
    private final EmailService emailService;
    private final com.academy.repository.RefreshTokenRepository refreshTokenRepository;

    private static final String PASSWORD_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$!";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    @Override
    @Transactional
    public UserResponse adminCreateUser(AdminCreateUserRequest request) {
        String email = request.getEmail().toLowerCase().trim();

        if (userRepository.existsByEmail(email)) {
            throw new BadRequestException("A user with this email already exists");
        }

        String rawPassword = generatePassword(12);

        User user = User.builder()
                .email(email)
                .fullName(request.getFullName().trim())
                .role(request.getRole())
                .passwordHash(passwordEncoder.encode(rawPassword))
                .isEmailVerified(true)
                .build();

        User saved = userRepository.save(user);
        emailService.sendAccountCreatedEmail(saved, rawPassword);

        log.info("Admin created user: {} with role: {}", email, request.getRole());
        return UserResponse.fromEntity(saved);
    }

    private String generatePassword(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(PASSWORD_CHARS.charAt(SECURE_RANDOM.nextInt(PASSWORD_CHARS.length())));
        }
        return sb.toString();
    }

    @Override
    public User findById(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
    }

    @Override
    public User findByEmail(String email) {
        return userRepository.findByEmail(email.toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
    }

    @Override
    public UserResponse getUserById(UUID id) {
        User user = findById(id);
        return UserResponse.fromEntity(user);
    }

    @Override
    @Transactional
    public UserResponse updateProfile(UpdateProfileRequest request) {
        User user = getCurrentUser();

        if (request.getFullName() != null) {
            user.setFullName(request.getFullName());
        }
        if (request.getBio() != null) {
            user.setBio(request.getBio());
        }
        if (request.getPhone() != null) {
            user.setPhone(request.getPhone());
        }
        if (request.getSocialLinks() != null) {
            user.setSocialLinks(request.getSocialLinks());
        }

        user = userRepository.save(user);
        log.info("Profile updated for user: {}", user.getEmail());

        return UserResponse.fromEntity(user);
    }

    @Override
    @Transactional
    public String uploadAvatar(MultipartFile file) {
        User user = getCurrentUser();

        // 1 MB max, real JPEG/PNG/WebP content (AVATAR_001..003 otherwise).
        AvatarImageValidator.ValidatedAvatar avatar = AvatarImageValidator.validate(file);

        String previous = user.getAvatarUrl();
        String avatarUrl = fileStorageService.storeBytes(avatar.bytes(), "avatars", avatar.extension());
        user.setAvatarUrl(avatarUrl);
        userRepository.save(user);

        if (previous != null && !previous.isBlank() && !previous.startsWith("http")) {
            fileStorageService.deleteFile(previous);
        }

        log.info("Avatar uploaded for user: {}", user.getEmail());

        return avatarUrl;
    }

    @Override
    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        User user = getCurrentUser();

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);

        log.info("Password changed for user: {}", user.getEmail());
    }

    @Override
    @Transactional
    public void updateNotificationPreferences(String preferences) {
        User user = getCurrentUser();
        user.setNotificationPreferences(preferences);
        userRepository.save(user);
    }

    @Override
    public String getNotificationPreferences() {
        User user = getCurrentUser();
        return user.getNotificationPreferences();
    }

    @Override
    public PageResponse<UserResponse> getAllUsers(int page, int size, String search, UserRole role) {
        PageRequest pageRequest = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<User> users;
        boolean hasSearch = search != null && !search.isBlank();

        if (role != null && hasSearch) {
            users = userRepository.searchUsersByRole(role, search, pageRequest);
        } else if (role != null) {
            users = userRepository.findByRoleAndIsDeletedFalse(role, pageRequest);
        } else if (hasSearch) {
            users = userRepository.searchUsers(search, pageRequest);
        } else {
            users = userRepository.findByIsDeletedFalse(pageRequest);
        }

        // Real badge levels: the badge numbers for the whole page in a few grouped queries.
        PageResponse<UserResponse> result = PageResponse.from(users, UserResponse::fromEntity);
        badgeStatsService.apply(result.getContent());
        return result;
    }

    @Override
    public Map<String, Long> getUserStats() {
        // countByRole / countByIsDeletedFalse already exclude soft-deleted users
        Map<String, Long> stats = new LinkedHashMap<>();
        stats.put("total", userRepository.countByIsDeletedFalse());
        stats.put("students", userRepository.countByRole(UserRole.STUDENT));
        stats.put("instructors", userRepository.countByRole(UserRole.INSTRUCTOR));
        stats.put("admins", userRepository.countByRole(UserRole.ADMIN));
        return stats;
    }

    @Override
    public PageResponse<UserResponse> getInstructors(int page, int size, String search, String sort) {
        Sort order;
        if ("oldest".equalsIgnoreCase(sort)) {
            order = Sort.by(Sort.Direction.ASC, "createdAt");
        } else if ("name".equalsIgnoreCase(sort)) {
            order = Sort.by(Sort.Order.asc("fullName").ignoreCase());
        } else if (sort == null || sort.isBlank() || "newest".equalsIgnoreCase(sort)) {
            order = Sort.by(Sort.Direction.DESC, "createdAt");
        } else {
            throw new BadRequestException("Invalid sort: " + sort + " (expected newest, oldest or name)");
        }
        PageRequest pageRequest = PageRequest.of(page, size, order);
        Page<User> users;

        if (search != null && !search.isBlank()) {
            users = userRepository.searchUsersByRole(UserRole.INSTRUCTOR, search, pageRequest);
        } else {
            users = userRepository.findByRoleAndIsDeletedFalse(UserRole.INSTRUCTOR, pageRequest);
        }

        return PageResponse.from(users, user -> {
            UserResponse response = UserResponse.fromEntity(user);
            response.setTotalCourses(courseRepository.countByInstructor(user));
            response.setTotalStudents(enrollmentRepository.countStudentsByInstructor(user));
            return response;
        });
    }

    /** Letters and digits only, no look-alikes (0/O, 1/l/I), easy to read out or type on a phone. */
    private static final String RESET_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

    @Override
    @Transactional
    public String adminResetPassword(UUID userId) {
        User user = findById(userId);
        if (Boolean.TRUE.equals(user.getIsDeleted())) {
            throw new BadRequestException("This account was deleted");
        }
        if (user.getRole() == UserRole.ADMIN) {
            throw new BadRequestException("Admin passwords cannot be reset from here");
        }
        StringBuilder sb = new StringBuilder(10);
        for (int i = 0; i < 10; i++) {
            sb.append(RESET_CHARS.charAt(SECURE_RANDOM.nextInt(RESET_CHARS.length())));
        }
        String raw = sb.toString();
        user.setPasswordHash(passwordEncoder.encode(raw));
        user.setMustChangePassword(true);
        user.setPasswordResetToken(null);
        user.setPasswordResetTokenExpiresAt(null);
        // Staff checked who they are, so a mailbox that cannot receive mail must not lock them out.
        user.setIsEmailVerified(true);
        userRepository.save(user);
        refreshTokenRepository.revokeAllByUser(user);

        String by = "unknown";
        Object principal = SecurityContextHolder.getContext().getAuthentication() != null
                ? SecurityContextHolder.getContext().getAuthentication().getPrincipal() : null;
        if (principal instanceof UserPrincipal up) by = up.getEmail();
        log.info("Password reset by staff {} for user {} (id={})", by, user.getEmail(), userId);
        return raw;
    }

    @Override
    @Transactional
    public void banUser(UUID userId, String reason) {
        User user = findById(userId);
        user.setIsBanned(true);
        user.setBannedAt(LocalDateTime.now());
        user.setBanReason(reason);
        userRepository.save(user);
        // End every session now (the access-token filter also refuses banned users).
        refreshTokenRepository.revokeAllByUser(user);

        log.info("User banned: {} - Reason: {}", user.getEmail(), reason);
    }

    @Override
    @Transactional
    public void unbanUser(UUID userId) {
        User user = findById(userId);
        user.setIsBanned(false);
        user.setBannedAt(null);
        user.setBanReason(null);
        userRepository.save(user);

        log.info("User unbanned: {}", user.getEmail());
    }

    @Override
    @Transactional
    public UserResponse setEliteApproval(UUID userId, boolean approved) {
        User user = findById(userId);
        if (user.getRole() != com.academy.entity.enums.UserRole.STUDENT) {
            throw new com.academy.exception.BadRequestException("Only students can receive the Elite badge");
        }
        user.setEliteApprovedAt(approved ? LocalDateTime.now() : null);
        userRepository.save(user);
        log.info("Elite approval {} for user {}", approved ? "granted" : "withdrawn", user.getEmail());
        return badgeStatsService.apply(UserResponse.fromEntity(user));
    }

    @Override
    @Transactional
    public void deleteUser(UUID userId) {
        User user = findById(userId);

        // Soft delete: keep the row (preserves financial/audit data and avoids FK
        // conflicts) but hide it everywhere via @SQLRestriction. Anonymise the email
        // so it can be reused for a future sign-up, ban the account, and drop refresh
        // tokens to force an immediate logout.
        String originalEmail = user.getEmail();
        user.setEmail("deleted+" + user.getId() + "@deleted.local");
        user.setIsBanned(true);
        user.setIsDeleted(true);
        if (user.getRefreshTokens() != null) {
            user.getRefreshTokens().clear(); // orphanRemoval removes the tokens
        }
        userRepository.save(user);

        log.info("User soft-deleted: {} (id={})", originalEmail, userId);
    }

    private User getCurrentUser() {
        UserPrincipal userPrincipal = (UserPrincipal) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal();
        return findById(userPrincipal.getId());
    }
}
