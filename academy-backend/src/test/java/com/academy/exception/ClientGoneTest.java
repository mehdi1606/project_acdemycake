package com.academy.exception;

import org.junit.jupiter.api.Test;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;

/** A visitor who closes the page mid-download is not a server error. */
class ClientGoneTest {

    @Test
    void brokenPipeAndResetAreTheVisitorLeaving() {
        assertTrue(GlobalExceptionHandler.isClientGone(new IOException("Broken pipe")));
        assertTrue(GlobalExceptionHandler.isClientGone(new IOException("Connection reset by peer")));
        assertTrue(GlobalExceptionHandler.isClientGone(new RuntimeException("wrapped", new IOException("Broken pipe"))));
    }

    @Test
    void realFailuresStayErrors() {
        assertFalse(GlobalExceptionHandler.isClientGone(new IOException("No space left on device")));
        assertFalse(GlobalExceptionHandler.isClientGone(new NullPointerException()));
        assertFalse(GlobalExceptionHandler.isClientGone(new IllegalStateException("boom")));
    }
}
