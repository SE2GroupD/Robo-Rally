package com.groupd.roborally.profile.exception;

/** A profile change that breaks one of the profile rules; the message says why. */
public class InvalidProfileException extends RuntimeException {
    public InvalidProfileException(String message) {
        super(message);
    }
}
