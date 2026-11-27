package com.groupd.roborally.maps.controller;

import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.service.MapLayoutService;
import com.groupd.roborally.room.service.RoomService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/games")
public class RoomMapController {
    private final RoomService rooms;
    private final MapLayoutService maps;

    public RoomMapController(RoomService rooms, MapLayoutService maps) {
        this.rooms = rooms;
        this.maps = maps;
    }

    @GetMapping("/{gameId}/maps")
    public List<MapLayout> list(@PathVariable UUID gameId, @AuthenticationPrincipal Jwt jwt) {
        var room = rooms.getRoom(gameId, jwt.getSubject());
        if (room.hostPlayerId().equals(jwt.getSubject())) {
            return maps.getLayoutsForOwner(jwt.getSubject());
        }

        var visible = new ArrayList<>(maps.getLayouts());
        if (visible.stream().noneMatch(layout -> layout.mapId().equals(room.mapId()))) {
            visible.add(maps.getLayout(room.mapId()));
        }
        return List.copyOf(visible);
    }
}
