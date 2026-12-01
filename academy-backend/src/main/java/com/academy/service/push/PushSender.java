package com.academy.service.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.UUID;

/** Sends phone/computer notifications in the background so the request that caused them is never slowed down. */
@Slf4j
@Service
@RequiredArgsConstructor
public class PushSender {

    private final WebPushService push;

    /** To every device of one member (nothing happens if they never turned notifications on). */
    @Async
    public void toUser(UUID userId, WebPushService.Message msg) {
        try {
            push.send(msg, userId);
        } catch (Exception e) {
            log.warn("Push to member {} failed: {}", userId, e.getMessage());
        }
    }

    /** To every device that turned notifications on, visitors included. */
    @Async
    public void toEveryone(WebPushService.Message msg) {
        try {
            push.send(msg, null);
        } catch (Exception e) {
            log.warn("Broadcast push failed: {}", e.getMessage());
        }
    }
}
