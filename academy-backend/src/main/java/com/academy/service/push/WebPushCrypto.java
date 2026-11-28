package com.academy.service.push;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.*;
import java.util.Arrays;
import java.util.Base64;

/**
 * Web Push with plain JDK crypto, no extra library:
 * message encryption (RFC 8291, "aes128gcm" content coding, RFC 8188)
 * and the VAPID header that identifies our server (RFC 8292).
 */
public final class WebPushCrypto {

    private WebPushCrypto() {}

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final ECParameterSpec P256 = p256();

    private static ECParameterSpec p256() {
        try {
            AlgorithmParameters p = AlgorithmParameters.getInstance("EC");
            p.init(new ECGenParameterSpec("secp256r1"));
            return p.getParameterSpec(ECParameterSpec.class);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    // ── base64url ────────────────────────────────────────────────────────────

    public static String b64(byte[] b) { return Base64.getUrlEncoder().withoutPadding().encodeToString(b); }

    public static byte[] unb64(String s) {
        String t = s.trim().replace('+', '-').replace('/', '_').replace("=", "");
        return Base64.getUrlDecoder().decode(t);
    }

    // ── keys ─────────────────────────────────────────────────────────────────

    public static KeyPair newKeyPair() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
            g.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
            return g.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Uncompressed point, 65 bytes: 0x04 || X || Y. */
    public static byte[] rawPublic(ECPublicKey k) {
        byte[] out = new byte[65];
        out[0] = 4;
        put32(k.getW().getAffineX(), out, 1);
        put32(k.getW().getAffineY(), out, 33);
        return out;
    }

    public static byte[] rawPrivate(ECPrivateKey k) {
        byte[] out = new byte[32];
        put32(k.getS(), out, 0);
        return out;
    }

    public static ECPublicKey publicFromRaw(byte[] raw) {
        if (raw.length != 65 || raw[0] != 4) throw new IllegalArgumentException("Not an uncompressed P-256 point");
        try {
            ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(raw, 1, 33)), new BigInteger(1, Arrays.copyOfRange(raw, 33, 65)));
            return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, P256));
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("Invalid P-256 public key", e);
        }
    }

    public static ECPrivateKey privateFromRaw(byte[] raw) {
        try {
            return (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, raw), P256));
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("Invalid P-256 private key", e);
        }
    }

    private static void put32(BigInteger v, byte[] out, int off) {
        byte[] b = v.toByteArray();
        int len = Math.min(b.length, 32);
        System.arraycopy(b, b.length - len, out, off + 32 - len, len);
    }

    // ── encryption (RFC 8291) ────────────────────────────────────────────────

    /** Encrypts {@code plaintext} for one subscription; returns the request body. */
    public static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] authSecret) {
        KeyPair as = newKeyPair();
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(plaintext, uaPublic, authSecret, (ECPrivateKey) as.getPrivate(), (ECPublicKey) as.getPublic(), salt);
    }

    /** Deterministic form (fixed server key and salt), used by the RFC 8291 test vector. */
    static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] authSecret,
                          ECPrivateKey asPrivate, ECPublicKey asPublicKey, byte[] salt) {
        try {
            byte[] asPublic = rawPublic(asPublicKey);
            KeyAgreement ka = KeyAgreement.getInstance("ECDH");
            ka.init(asPrivate);
            ka.doPhase(publicFromRaw(uaPublic), true);
            byte[] ecdh = ka.generateSecret();

            byte[] prkKey = hmac(authSecret, ecdh);
            byte[] keyInfo = concat("WebPush: info".getBytes(StandardCharsets.US_ASCII), new byte[]{0}, uaPublic, asPublic, new byte[]{1});
            byte[] ikm = hmac(prkKey, keyInfo);

            byte[] prk = hmac(salt, ikm);
            byte[] cek = Arrays.copyOf(hmac(prk, concat("Content-Encoding: aes128gcm".getBytes(StandardCharsets.US_ASCII), new byte[]{0, 1})), 16);
            byte[] nonce = Arrays.copyOf(hmac(prk, concat("Content-Encoding: nonce".getBytes(StandardCharsets.US_ASCII), new byte[]{0, 1})), 12);

            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
            byte[] cipher = c.doFinal(concat(plaintext, new byte[]{2}));   // 0x02 = last (and only) record

            ByteBuffer header = ByteBuffer.allocate(16 + 4 + 1 + 65);
            header.put(salt).putInt(4096).put((byte) 65).put(asPublic);
            return concat(header.array(), cipher);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Push encryption failed", e);
        }
    }

    // ── VAPID (RFC 8292) ─────────────────────────────────────────────────────

    /** Value for the Authorization header: {@code vapid t=<jwt>, k=<public key>}. */
    public static String vapidAuthorization(String endpoint, String subject, ECPrivateKey priv, byte[] pubRaw, long expiresEpochSec) {
        java.net.URI u = java.net.URI.create(endpoint);
        String aud = u.getScheme() + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
        String header = b64("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8));
        String claims = b64(("{\"aud\":\"" + aud + "\",\"exp\":" + expiresEpochSec + ",\"sub\":\"" + subject + "\"}").getBytes(StandardCharsets.UTF_8));
        String signingInput = header + "." + claims;
        try {
            Signature s = Signature.getInstance("SHA256withECDSA");
            s.initSign(priv);
            s.update(signingInput.getBytes(StandardCharsets.US_ASCII));
            String jwt = signingInput + "." + b64(derToJose(s.sign()));
            return "vapid t=" + jwt + ", k=" + b64(pubRaw);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("VAPID signing failed", e);
        }
    }

    /** DER ECDSA signature → 64-byte R || S, as JWS ES256 requires. */
    static byte[] derToJose(byte[] der) {
        int off = 2;
        if ((der[1] & 0xff) == 0x81) off = 3;
        int rLen = der[off + 1];
        byte[] r = Arrays.copyOfRange(der, off + 2, off + 2 + rLen);
        int sOff = off + 2 + rLen;
        int sLen = der[sOff + 1];
        byte[] s = Arrays.copyOfRange(der, sOff + 2, sOff + 2 + sLen);
        byte[] out = new byte[64];
        put32(new BigInteger(1, r), out, 0);
        put32(new BigInteger(1, s), out, 32);
        return out;
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        return m.doFinal(data);
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] p : parts) o.writeBytes(p);
        return o.toByteArray();
    }
}
