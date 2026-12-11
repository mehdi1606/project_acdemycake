package com.academy.service.impl;

import com.academy.exception.ConflictException;
import com.academy.exception.ServiceUnavailableException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Our calls to the LiveKit server API (Twirp over HTTP, inside the Docker network).
 * Publish rights are only ever changed here, on the server: a browser can never give
 * itself the right to publish.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LiveKitRoomApi {

    private final LiveKitTokenService tokens;
    private final ObjectMapper json;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();

    /** Internal address of the LiveKit server (not the public wss:// one). */
    @Value("${app.livekit.api-url:http://livekit:7880}")
    private String apiUrl;

    /**
     * Sets what one person in the room may publish, and their metadata (role shown to everyone).
     * @param sources e.g. ["CAMERA", "MICROPHONE"]; empty = watch only
     * @throws ConflictException when that person is not in the room
     */
    public void setPublish(String room, String identity, List<String> sources, String metadata) {
        Map<String, Object> permission = new LinkedHashMap<>();
        permission.put("canSubscribe", true);
        permission.put("canPublish", !sources.isEmpty());
        permission.put("canPublishData", true);
        permission.put("canPublishSources", sources);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("room", room);
        body.put("identity", identity);
        body.put("permission", permission);
        if (metadata != null) body.put("metadata", metadata);
        call("UpdateParticipant", room, body);
    }

    private void call(String method, String room, Map<String, Object> body) {
        String base = apiUrl == null ? "" : apiUrl.replaceAll("/+$", "");
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/twirp/livekit.RoomService/" + method))
                    .timeout(Duration.ofSeconds(6))
                    .header("Authorization", "Bearer " + tokens.serverToken(room))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() == 404 || (res.body() != null && res.body().contains("\"not_found\""))) {
                throw new ConflictException("This person is no longer in the live.");
            }
            if (res.statusCode() / 100 != 2) {
                log.warn("LiveKit {} failed: HTTP {} {}", method, res.statusCode(), res.body());
                throw new ServiceUnavailableException("The live server did not answer. Try again.");
            }
        } catch (ConflictException | ServiceUnavailableException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ServiceUnavailableException("The live server did not answer. Try again.");
        } catch (Exception e) {
            log.warn("LiveKit {} failed: {}", method, e.getMessage());
            throw new ServiceUnavailableException("The live server did not answer. Try again.");
        }
    }
}
