package com.academy.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Lighter copies of uploaded photos (course covers, category pictures, avatars, cake photos),
 * so a card or an avatar doesn't download a 4 MB original. Each copy is made once, the first time
 * it is asked for, and kept next to the uploads in ".sized/{width}/".
 */
@Slf4j
@Service
public class ImageResizer {

    /** The only widths we make, so the copies stay few. */
    private static final int[] WIDTHS = {160, 256, 320, 480, 640, 960, 1280, 1920};
    private static final Set<String> TYPES = Set.of("jpg", "jpeg", "png");
    /** Bigger pictures than this are served as they are (the backend has a small memory). */
    private static final long MAX_PIXELS = 24_000_000L;

    private final Set<Path> inProgress = ConcurrentHashMap.newKeySet();
    /** At most two pictures opened at once; the others get the original meanwhile. */
    private final Semaphore slots = new Semaphore(2);

    /**
     * The path of the copy of {@code original} at the width asked for (rounded up to one of
     * {@link #WIDTHS}), made now if needed. Null when the original should be served as it is:
     * not a jpg/png, already that small, unreadable, or too big to open safely.
     */
    public Path sized(Path uploadRoot, Path original, String widthParam) {
        int width = pick(widthParam);
        if (width <= 0) return null;
        String name = original.getFileName().toString();
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        if (!TYPES.contains(ext)) return null;

        Path rel = uploadRoot.relativize(original);
        Path base = uploadRoot.resolve(".sized").resolve(String.valueOf(width)).resolve(rel).normalize();
        if (!base.startsWith(uploadRoot)) return null;
        Path jpg = Path.of(base + ".jpg");
        Path png = Path.of(base + ".png");
        try {
            long srcTime = Files.getLastModifiedTime(original).toMillis();
            for (Path p : new Path[]{jpg, png}) {
                if (Files.exists(p) && Files.getLastModifiedTime(p).toMillis() >= srcTime) return p;
            }
            if (!inProgress.add(base)) return null; // someone else is making it: serve the original this time
            try {
                if (!slots.tryAcquire(5, TimeUnit.SECONDS)) return null;
                try {
                    return make(original, width, jpg, png);
                } finally {
                    slots.release();
                }
            } finally {
                inProgress.remove(base);
            }
        } catch (Exception | LinkageError | OutOfMemoryError e) { // LinkageError: no image library on this Java
            log.warn("Could not make a {}px copy of {}: {}", width, rel, e.toString());
            return null;
        }
    }

    private Path make(Path original, int width, Path jpg, Path png) throws IOException {
        int[] size = dimensions(original);
        if (size == null || (long) size[0] * size[1] > MAX_PIXELS) return null;
        if (size[0] <= width) return null; // already small enough
        BufferedImage src = ImageIO.read(original.toFile());
        if (src == null) return null;
        boolean alpha = src.getColorModel().hasAlpha() && hasTransparentPixels(src);
        int h = Math.max(1, Math.round(src.getHeight() * (width / (float) src.getWidth())));
        BufferedImage out = new BufferedImage(width, h, alpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            if (!alpha) {
                g.setColor(java.awt.Color.WHITE);
                g.fillRect(0, 0, width, h);
            }
            g.drawImage(src, 0, 0, width, h, null);
        } finally {
            g.dispose();
        }
        Path target = alpha ? png : jpg;
        Files.createDirectories(target.getParent());
        Path tmp = Files.createTempFile(target.getParent(), ".part", alpha ? ".png" : ".jpg");
        try {
            if (alpha) ImageIO.write(out, "png", tmp.toFile());
            else writeJpeg(out, tmp);
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(tmp);
        }
        return target;
    }

    private static void writeJpeg(BufferedImage img, Path to) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam p = writer.getDefaultWriteParam();
        p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        p.setCompressionQuality(0.84f);
        try (ImageOutputStream os = ImageIO.createImageOutputStream(to.toFile())) {
            writer.setOutput(os);
            writer.write(null, new IIOImage(img, null, null), p);
        } finally {
            writer.dispose();
        }
    }

    /** Width and height read from the file header, without opening the whole picture. */
    private static int[] dimensions(Path file) throws IOException {
        try (ImageInputStream in = ImageIO.createImageInputStream(file.toFile())) {
            if (in == null) return null;
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) return null;
            ImageReader r = readers.next();
            try {
                r.setInput(in);
                return new int[]{r.getWidth(0), r.getHeight(0)};
            } finally {
                r.dispose();
            }
        }
    }

    /** Many PNG photos have an alpha channel but no see-through pixel: those become JPEGs. */
    private static boolean hasTransparentPixels(BufferedImage img) {
        int stepX = Math.max(1, img.getWidth() / 64), stepY = Math.max(1, img.getHeight() / 64);
        for (int y = 0; y < img.getHeight(); y += stepY) {
            for (int x = 0; x < img.getWidth(); x += stepX) {
                if ((img.getRGB(x, y) >>> 24) < 250) return true;
            }
        }
        return false;
    }

    private static int pick(String param) {
        int asked;
        try {
            asked = Integer.parseInt(param.trim());
        } catch (Exception e) {
            return -1;
        }
        if (asked <= 0) return -1;
        for (int w : WIDTHS) if (w >= asked) return w;
        return WIDTHS[WIDTHS.length - 1];
    }
}
