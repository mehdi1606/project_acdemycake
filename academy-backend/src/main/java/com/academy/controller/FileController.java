package com.academy.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.academy.security.FileUrlSigner;
import com.academy.service.ImageResizer;

import java.net.MalformedURLException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;

/**
 * Serves uploaded files with correct Content-Type and Content-Disposition headers
 * so PDFs and images display inline in the browser instead of being downloaded.
 *
 * Replaces the static-resource handler in WebMvcConfig for /files/** so that
 * we have full control over response headers.
 */
@RestController
@RequestMapping("/files")
public class FileController {

    @Value("${app.file.upload-dir}")
    private String uploadDir;

    // MIME types that should display inline in the browser
    private static final Map<String, String> INLINE_TYPES = Map.of(
        "pdf",  "application/pdf",
        "png",  "image/png",
        "jpg",  "image/jpeg",
        "jpeg", "image/jpeg",
        "gif",  "image/gif",
        "webp", "image/webp",
        "svg",  "image/svg+xml",
        "mp4",  "video/mp4",
        "webm", "video/webm",
        "ogg",  "video/ogg"
    );

    private final FileUrlSigner fileUrlSigner;
    private final ImageResizer imageResizer;

    public FileController(FileUrlSigner fileUrlSigner, ImageResizer imageResizer) {
        this.fileUrlSigner = fileUrlSigner;
        this.imageResizer = imageResizer;
    }

    @GetMapping("/**")
    public ResponseEntity<Resource> serveFile(HttpServletRequest request) {
        // Extract the relative path after /files/
        String requestUri = request.getRequestURI();
        String relativePath = requestUri.startsWith("/files/")
            ? requestUri.substring("/files/".length())
            : requestUri;
        relativePath = URLDecoder.decode(relativePath, StandardCharsets.UTF_8);

        // Paid course files: only reachable through a signed, expiring link that
        // the API hands out after checking the viewer has access to the course.
        boolean isProtected = FileUrlSigner.isProtected(relativePath);
        if (isProtected && !fileUrlSigner.isValid(relativePath,
                request.getParameter("exp"), request.getParameter("sig"))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        try {
            Path uploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
            Path filePath   = uploadPath.resolve(relativePath).normalize();

        // Security: prevent path traversal
        if (!filePath.startsWith(uploadPath)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // All self-hosted course video files (under {uploadDir}/videos/**) must be
        // served exclusively through VideoStreamingController, never as raw files
        // through /files/** (even if a legacy or signed link is presented).
        Path videosPath = uploadPath.resolve("videos").normalize();
        if (filePath.startsWith(videosPath)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

            Resource resource = new UrlResource(filePath.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                return ResponseEntity.notFound().build();
            }

            // ?w=640 on a public photo: a lighter copy at that width, made once and kept.
            String w = request.getParameter("w");
            if (w != null && !isProtected) {
                Path small = imageResizer.sized(uploadPath, filePath, w);
                if (small != null) {
                    String type = small.toString().endsWith(".png") ? "image/png" : "image/jpeg";
                    return ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(type))
                        .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                        // uploads get a new name when they change, so the copy can be kept a month
                        .header(HttpHeaders.CACHE_CONTROL, "public, max-age=2592000")
                        .header("X-Content-Type-Options", "nosniff")
                        .body(new UrlResource(small.toUri()));
                }
            }

            // Determine content type from extension
            String filename  = filePath.getFileName().toString();
            String extension = "";
            int dot = filename.lastIndexOf('.');
            if (dot >= 0) extension = filename.substring(dot + 1).toLowerCase();

            String mimeType       = INLINE_TYPES.getOrDefault(extension, MediaType.APPLICATION_OCTET_STREAM_VALUE);
            boolean displayInline = INLINE_TYPES.containsKey(extension);

            String disposition = displayInline
                ? "inline; filename=\"" + filename + "\""
                : "attachment; filename=\"" + filename + "\"";

            ResponseEntity.BodyBuilder response = ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mimeType))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                // Signed files must not be kept by shared caches.
                // Public uploads get a new random name when they change, so browsers (and the web
                // server's cache) can keep them a month instead of fetching them again every hour.
                .header(HttpHeaders.CACHE_CONTROL, isProtected ? "private, max-age=3600" : "public, max-age=2592000")
                .header("X-Content-Type-Options", "nosniff")
                .header("X-Frame-Options", "SAMEORIGIN");
            if ("svg".equals(extension)) {
                // An uploaded SVG can contain script; this keeps it a plain image.
                response.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
            }
            return response.body(resource);

        } catch (MalformedURLException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}
