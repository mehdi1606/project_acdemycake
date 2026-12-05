package com.academy.controller;

import com.academy.dto.request.SendMessageRequest;
import com.academy.dto.response.ApiResponse;
import com.academy.dto.response.ConversationResponse;
import com.academy.dto.response.MessageResponse;
import com.academy.dto.response.PageResponse;
import com.academy.service.MessageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/messages")
@RequiredArgsConstructor
@Tag(name = "Messages", description = "Direct messaging endpoints")
public class MessageController {

    private final MessageService messageService;
    private final com.academy.service.FileStorageService files;

    @GetMapping("/conversations")
    @Operation(summary = "Get all conversations")
    public ResponseEntity<ApiResponse<List<ConversationResponse>>> getConversations() {
        List<ConversationResponse> response = messageService.getConversations();
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/conversations/{userId}")
    @Operation(summary = "Get conversation with a specific user")
    public ResponseEntity<ApiResponse<PageResponse<MessageResponse>>> getConversation(
            @PathVariable UUID userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {

        PageResponse<MessageResponse> response = messageService.getConversation(userId, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    /** Uploads a picture to send in a message. Instructors and admins only; JPG, PNG or WebP up to 2 MB. */
    @PostMapping(value = "/attachments", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('INSTRUCTOR', 'ADMIN')")
    @Operation(summary = "Upload a picture for a message (instructors and admins)")
    public ResponseEntity<ApiResponse<String>> uploadAttachment(@RequestParam("file") org.springframework.web.multipart.MultipartFile file) {
        if (file == null || file.isEmpty()) throw new com.academy.exception.BadRequestException("The picture is empty");
        if (file.getSize() > 2 * 1024 * 1024) throw new com.academy.exception.BadRequestException("The picture is larger than 2 MB");
        byte[] b;
        try { b = file.getBytes(); } catch (java.io.IOException e) { throw new com.academy.exception.BadRequestException("The picture could not be read"); }
        String ext = null;
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) ext = "jpg";
        else if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') ext = "png";
        else if (b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') ext = "webp";
        if (ext == null) throw new com.academy.exception.BadRequestException("Use a JPG, PNG or WebP picture");
        String url = files.getFileUrl(files.storeBytes(b, com.academy.service.impl.MessageServiceImpl.ATTACHMENT_DIR, ext));
        return ResponseEntity.ok(ApiResponse.success("Picture uploaded", url));
    }

    @PostMapping("/send")
    @Operation(summary = "Send a message")
    public ResponseEntity<ApiResponse<MessageResponse>> sendMessage(@Valid @RequestBody SendMessageRequest request) {
        MessageResponse response = messageService.sendMessage(request);
        return ResponseEntity.ok(ApiResponse.success("Message sent", response));
    }

    @PutMapping("/{id}/read")
    @Operation(summary = "Mark message as read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(@PathVariable UUID id) {
        messageService.markAsRead(id);
        return ResponseEntity.ok(ApiResponse.success("Message marked as read"));
    }

    @PutMapping("/conversations/{userId}/read")
    @Operation(summary = "Mark all messages in conversation as read")
    public ResponseEntity<ApiResponse<Void>> markConversationAsRead(@PathVariable UUID userId) {
        messageService.markConversationAsRead(userId);
        return ResponseEntity.ok(ApiResponse.success("Conversation marked as read"));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a message")
    public ResponseEntity<ApiResponse<Void>> deleteMessage(@PathVariable UUID id) {
        messageService.deleteMessage(id);
        return ResponseEntity.ok(ApiResponse.success("Message deleted"));
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Get unread message count")
    public ResponseEntity<ApiResponse<Long>> getUnreadCount() {
        long count = messageService.getUnreadCount();
        return ResponseEntity.ok(ApiResponse.success(count));
    }
}
