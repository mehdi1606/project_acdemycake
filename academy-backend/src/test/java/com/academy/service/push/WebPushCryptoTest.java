package com.academy.service.push;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.util.Arrays;
import java.util.Base64;

import static com.academy.service.push.WebPushCrypto.*;
import static org.junit.jupiter.api.Assertions.*;

class WebPushCryptoTest {

    /** The worked example of RFC 8291, section 5. */
    @Test
    void matchesRfc8291Example() {
        byte[] plaintext = "When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8);
        ECPrivateKey asPriv = privateFromRaw(unb64("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"));
        ECPublicKey asPub = publicFromRaw(unb64("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"));
        byte[] uaPub = unb64("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] auth = unb64("BTBZMqHH6r4Tts7J_aSIgg");
        byte[] salt = unb64("DGv6ra1nlYgDCS1FRnbzlw");

        byte[] body = encrypt(plaintext, uaPub, auth, asPriv, asPub, salt);

        assertEquals("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
                b64(body));
    }

    @Test
    void vapidTokenIsAValidEs256Jwt() throws Exception {
        var kp = newKeyPair();
        byte[] pub = rawPublic((ECPublicKey) kp.getPublic());
        assertEquals(65, pub.length);
        String h = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", "https://saralowe.ma",
                (ECPrivateKey) kp.getPrivate(), pub, 2_000_000_000L);
        assertTrue(h.startsWith("vapid t="));
        String jwt = h.substring(8, h.indexOf(", k="));
        String[] parts = jwt.split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertTrue(claims.contains("\"aud\":\"https://fcm.googleapis.com\""));

        // Verify the raw R||S signature with the public key (convert back to DER).
        byte[] rs = Base64.getUrlDecoder().decode(parts[2]);
        assertEquals(64, rs.length);
        Signature v = Signature.getInstance("SHA256withECDSAinP1363Format");
        v.initVerify(publicFromRaw(pub));
        v.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertTrue(v.verify(rs));

        // Raw private key round-trips.
        assertArrayEquals(rawPrivate((ECPrivateKey) kp.getPrivate()),
                rawPrivate(privateFromRaw(rawPrivate((ECPrivateKey) kp.getPrivate()))));
        assertFalse(Arrays.equals(new byte[32], rawPrivate((ECPrivateKey) kp.getPrivate())));
    }
}
