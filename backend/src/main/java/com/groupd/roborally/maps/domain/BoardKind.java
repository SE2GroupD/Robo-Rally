package com.groupd.roborally.maps.domain;

public enum BoardKind {
    START("start", 3),
    GAME("game", 10);

    private final String value;
    private final int width;

    BoardKind(String value, int width) {
        this.value = value;
        this.width = width;
    }

    public String getValue() {
        return value;
    }

    public int getWidth() {
        return width;
    }
}
