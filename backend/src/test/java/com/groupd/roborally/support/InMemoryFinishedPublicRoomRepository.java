package com.groupd.roborally.support;

import com.groupd.roborally.room.model.PublicRoom;
import com.groupd.roborally.room.repository.FinishedPublicRoomRepository;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class InMemoryFinishedPublicRoomRepository implements FinishedPublicRoomRepository {
    private final ConcurrentHashMap<UUID, Finish> finishes = new ConcurrentHashMap<>();

    @Override
    public void save(Finish finish) {
        finishes.putIfAbsent(finish.room().gameId(), finish);
    }

    @Override
    public List<PublicRoom> findRecent(int limit) {
        return finishes.values().stream()
                .sorted(Comparator.comparing(Finish::finishedAt).thenComparing(finish -> finish.room().gameId()).reversed())
                .limit(limit).map(Finish::room).toList();
    }

    @Override
    public boolean exists(UUID gameId) {
        return finishes.containsKey(gameId);
    }

    @Override
    public int anonymiseHost(String playerId, String replacementName) {
        // This fake keeps no match history, so it cannot tell which host was this player.
        return 0;
    }
}
