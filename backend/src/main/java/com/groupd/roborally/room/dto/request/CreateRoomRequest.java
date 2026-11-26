package com.groupd.roborally.room.dto.request;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers, Boolean wormInStartingDecks,
                                Boolean trojanHorseInStartingDecks) {}