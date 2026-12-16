package com.groupd.roborally.room.service;

import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.messaging.RoomAccessRevoker;
import com.groupd.roborally.room.repository.RoomRepository;
import com.groupd.roborally.maps.service.MapLayoutService;
import com.groupd.roborally.profile.service.ProfileService;
import org.springframework.beans.factory.annotation.Autowired;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.groupd.roborally.room.exception.PlayerKickedException;
import com.groupd.roborally.room.exception.IncompleteSelectionsException;
import com.groupd.roborally.room.exception.RoomFullException;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.ReservedRobotName;
import com.groupd.roborally.room.model.RobotNamePool;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.model.RoomPlayer;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Locale;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class DefaultRoomService implements RoomService {
    private static final Logger LOGGER = LoggerFactory.getLogger(DefaultRoomService.class);
    // Active rooms are temporary: restarting the backend clears the repository.
    private final RoomRepository roomRepository;
    // Suggested names are held for the player they were offered to, so no one else is offered or can save them.
    private final Map<UUID, Map<String, String>> suggestionsByGame = new ConcurrentHashMap<>();
    // Names already offered to each player, so suggestions do not repeat until the whole pool has been offered.
    private final Map<UUID, Map<String, Set<String>>> offeredByGame = new ConcurrentHashMap<>();
    // Players the host kicked, with the reason (null for none), so their next room request can tell them why.
    private final Map<UUID, Map<String, KickReason>> kickedByGame = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private static final String CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final List<Integer> ROBOT_IDS = List.of(1, 2, 3, 4, 5, 6);
    // The six robots from the rulebook, one per seat, so a free default always exists.
    static final List<String> DEFAULT_ROBOT_NAMES = List.of("Hammer Bot", "Hulk x90", "Smash Bot", "Spin Bot", "Twonky", "Zoom Bot");
    static final int MAX_ROBOT_NAME_LENGTH = 20;

    private final MapLayoutService mapLayoutService;
    private final RoomEventPublisher roomEventPublisher;
    private final RoomCoordinator coordinator;
    private final RoomAccessRevoker accessRevoker;
    private final ProfileService profileService;

    public DefaultRoomService(MapLayoutService mapLayoutService, RoomRepository roomRepository, RoomEventPublisher roomEventPublisher, RoomCoordinator coordinator, RoomAccessRevoker accessRevoker) {
        this(mapLayoutService, roomRepository, roomEventPublisher, coordinator, accessRevoker, null);
    }

    @Autowired
    public DefaultRoomService(MapLayoutService mapLayoutService, RoomRepository roomRepository, RoomEventPublisher roomEventPublisher, RoomCoordinator coordinator, RoomAccessRevoker accessRevoker, ProfileService profileService) {
        this.mapLayoutService = mapLayoutService;
        this.roomRepository = roomRepository;
        this.roomEventPublisher = roomEventPublisher;
        this.coordinator = coordinator;
        this.accessRevoker = accessRevoker;
        this.profileService = profileService;
    }

    /** A preference is optional and never overrides a robot already selected by another player. */
    private Integer availableFavourite(String playerId, List<RoomPlayer> players) {
        if (profileService == null) return null;
        try {
            var profile = profileService.getProfile(playerId);
            Integer favourite = profile == null ? null : profile.favouriteRobot();
            if (favourite == null || !ROBOT_IDS.contains(favourite)) return null;
            return players.stream().anyMatch(player -> favourite.equals(player.avatarId())) ? null : favourite;
        } catch (RuntimeException exception) {
            LOGGER.warn("Could not load a favourite robot for a room player", exception);
            return null;
        }
    }

    public GameMap createGameMap(GameRoom room) {
        return GameMap.createFromLayout(mapLayoutService.getLayout(room.mapId()));
    }

    private List<Position> getSpawnPositions(GameRoom room) {
        return createGameMap(room).getSpawnPositions();
    }

    @Override
    public int getRoomCapacity(GameRoom room) {
        return Math.min(room.maxPlayers(), getSpawnPositions(room).size());
    }

    public List<Tile> getStartTiles(GameRoom room) {
        var board = createGameMap(room);
        var tiles = new HashMap<Position, Tile>();
        board.getSpecialTiles().forEach(tile -> tiles.put(new Position(tile.x(), tile.y()), tile));

        return board.getSpawnPositions().stream().map(position -> tiles.get(position).copyWithOccupant(
                room.players().stream().filter(player -> position.equals(player.startPosition()))
                        .map(RoomPlayer::playerId).findFirst().orElse(null))).toList();
    }

    // Now accepts secure playerId from the controller/JWT
    public synchronized GameRoom createRoom(String playerName, String playerId) {
        return createRoom(playerName, playerId, false);
    }

    public synchronized GameRoom createRoom(String playerName, String playerId, boolean training) {
        return createRoom(playerName, playerId, training, GameRoom.MAX_PLAYERS);
    }

    public synchronized GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers) {
        return createRoom(playerName, playerId, training, maxPlayers, false);
    }

    public synchronized GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers,
                                            boolean wormInStartingDecks) {
        return createRoom(playerName, playerId, training, maxPlayers, wormInStartingDecks, false);
    }

    public synchronized GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers,
                                            boolean wormInStartingDecks, boolean trojanHorseInStartingDecks) {
        if (playerName == null || playerName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Player name is required.");
        }
        requireValidLimit(maxPlayers);

        String code;
        do {
            code = generateCode();
        } while (roomRepository.findByCode(code) != null);

        // Use the actual JWT subject instead of generating a random UUID
        Integer favourite = training ? null : availableFavourite(playerId, List.of());
        RoomPlayer host = new RoomPlayer(playerId, playerName.strip(), favourite, null, DEFAULT_ROBOT_NAMES.getFirst());
        GameRoom room = new GameRoom(UUID.randomUUID(), code, host.playerId(), List.of(host), RoomStatus.WAITING, training, mapLayoutService.getDefaultLayout().mapId(), maxPlayers, wormInStartingDecks, trojanHorseInStartingDecks);
        roomRepository.save(room);
        return room;
    }

    // Now accepts secure playerId from the controller/JWT
    public GameRoom joinRoom(String roomCode, String playerName, String playerId) {
        if (playerName == null || playerName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Player name is required.");
        }
        if (roomCode == null || roomCode.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Room code is required.");
        }
        String code = roomCode.strip().toUpperCase(Locale.ROOT);
        if (!code.matches("[A-HJ-NP-Z2-9]{6}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid room code format.");
        }
        GameRoom room = roomRepository.findByCode(code);
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Room not found.");
        }

        UUID gameId = room.gameId();
        return coordinator.execute(gameId, () -> {
            GameRoom currentRoom = roomRepository.findById(gameId);
            if (currentRoom == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Room not found.");
            }

            // Idempotent join / rejoin: If the player is already a member (waiting or ongoing game), return the room.
            if (currentRoom.players().stream().anyMatch(player -> player.playerId().equals(playerId))) {
                return currentRoom;
            }
            if (currentRoom.training()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Training roomRepository are solo only.");
            }

            if (currentRoom.status() != RoomStatus.WAITING) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This room has already started.");
            }

            // A kicked player may join again; they are no longer marked as kicked.
            getKickedPlayers(currentRoom.gameId()).remove(playerId);

            // A map with fewer start tiles than the host's limit fills up early.
            int capacity = getRoomCapacity(currentRoom);
            if (currentRoom.players().size() >= capacity) {
                throw new RoomFullException(currentRoom.players().size(), capacity);
            }

            var players = new ArrayList<>(currentRoom.players());
            Integer favourite = availableFavourite(playerId, currentRoom.players());
            players.add(new RoomPlayer(playerId, playerName.strip(), favourite, null, findDefaultRobotName(currentRoom.players())));
            GameRoom updated = new GameRoom(currentRoom.gameId(), code, currentRoom.hostPlayerId(), players, currentRoom.status(), currentRoom.training(), currentRoom.mapId(), currentRoom.maxPlayers(), currentRoom.wormInStartingDecks(), currentRoom.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRobotNames(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    // Changed UUID to String for playerId
    public GameRoom getRoom(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = java.util.Optional.ofNullable(roomRepository.findById(gameId))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Room closed or not found."));
            if (playerId == null || room.players().stream().noneMatch(player -> player.playerId().equals(playerId))) {
                var kicked = kickedByGame.getOrDefault(gameId, Map.of());
                if (playerId != null && kicked.containsKey(playerId)) {
                    throw new PlayerKickedException(kicked.get(playerId));
                }
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Player is not in this room.");
            }
            return room;
        });
    }

    @Override
    public GameRoom startRoom(UUID gameId, String playerId, boolean autoAssignMissing) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            if (!room.hostPlayerId().equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can start.");
            }
            if (room.status() == RoomStatus.STARTED) {
                return room;
            }

            List<RoomPlayer> players;
            if (room.training()) {
                var available = new ArrayList<>(getSpawnPositions(room));
                room.players().stream().map(RoomPlayer::startPosition).forEach(available::remove);
                players = room.players().stream().map(player -> new RoomPlayer(
                        player.playerId(),
                        player.playerName(),
                        player.avatarId() != null ? player.avatarId() : 1,
                        player.startPosition() != null ? player.startPosition() : available.removeFirst(),
                        player.robotName()
                )).toList();
            } else {
                if (room.players().size() < 2) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "At least 2 players are required to start the battle.");
                }
                if (room.players().size() > room.maxPlayers()) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "The room exceeds its configured player limit.");
                }
                players = completeBattleSelections(room.players(), getSpawnPositions(room), autoAssignMissing);
            }

            GameRoom started = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), players,
                    RoomStatus.STARTED, room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
            roomRepository.save(started);
            publishRoomUpdated(started);
            return started;
        });
    }

    private List<RoomPlayer> completeBattleSelections(List<RoomPlayer> players, List<Position> spawns,
                                                       boolean autoAssignMissing) {
        var availableRobots = new ArrayList<>(ROBOT_IDS);
        var availableTiles = new ArrayList<>(spawns.stream().distinct().toList());
        int missingRobots = 0;
        int missingTiles = 0;
        for (RoomPlayer player : players) {
            if (player.avatarId() == null) {
                missingRobots++;
            } else if (!availableRobots.remove(player.avatarId())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A selected robot is invalid or already taken.");
            }
            if (player.startPosition() == null) {
                missingTiles++;
            } else if (!availableTiles.remove(player.startPosition())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A selected start tile is invalid or already taken.");
            }
        }
        if (missingRobots == 0 && missingTiles == 0) {
            return players;
        }
        if (missingRobots > availableRobots.size() || missingTiles > availableTiles.size()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Too few robots or start tiles for the players in this room.");
        }
        if (!autoAssignMissing) {
            throw new IncompleteSelectionsException();
        }

        Collections.shuffle(availableRobots, random);
        Collections.shuffle(availableTiles, random);
        var completed = new ArrayList<RoomPlayer>(players.size());
        for (RoomPlayer player : players) {
            var robot = player.avatarId() == null ? availableRobots.removeLast() : player.avatarId();
            var tile = player.startPosition() == null ? availableTiles.removeLast() : player.startPosition();
            completed.add(new RoomPlayer(player.playerId(), player.playerName(), robot, tile, player.robotName()));
        }
        return completed;
    }

    // Changed UUID to String for playerId
    public void leaveRoom(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            if (room.hostPlayerId().equals(playerId)) {
                roomRepository.remove(room.roomCode());
                accessRevoker.revokeRoom(gameId);
                suggestionsByGame.remove(gameId);
                offeredByGame.remove(gameId);
                kickedByGame.remove(gameId);
                // Members can no longer read the room, so this one last event tells them to look again and find it gone.
                publishRoomUpdated(room);
            } else {
                removePlayer(room, playerId);
                accessRevoker.revokePlayer(gameId, playerId, false);
            }
        });
    }

    /** Only the host can kick, in the lobby or mid-game, and never themselves. */
    public GameRoom kickPlayer(UUID gameId, String hostId, String playerId, KickReason reason) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, hostId);
            if (!room.hostPlayerId().equals(hostId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can kick players.");
            }
            if (hostId.equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The host cannot kick themselves.");
            }
            // The player may have left while the host was choosing; there is nothing left to do.
            if (room.players().stream().noneMatch(player -> player.playerId().equals(playerId))) {
                return room;
            }

            getKickedPlayers(gameId).put(playerId, reason);
            GameRoom updated = removePlayer(room, playerId);
            accessRevoker.revokePlayer(gameId, playerId, true);
            coordinator.publishAfterSuccess(() -> roomEventPublisher.publishPlayerKicked(gameId, playerId, reason));
            return updated;
        });
    }

    @Override
    public GameRoom findActiveRoomForPlayer(String playerId) {
        return roomRepository.findActiveByPlayerId(playerId);
    }

    @Override
    public List<GameRoom> findActiveRoomsForPlayer(String playerId) {
        return roomRepository.findAllActiveByPlayerId(playerId);
    }

    @Override
    public void deleteRoom(UUID gameId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomRepository.findById(gameId);
            if (room == null) {
                return;
            }
            roomRepository.remove(room.roomCode());
            accessRevoker.revokeRoom(gameId);
            suggestionsByGame.remove(gameId);
            offeredByGame.remove(gameId);
            kickedByGame.remove(gameId);
            publishRoomUpdated(room);
        });
    }

    @Override
    public void kickAbsentPlayer(UUID gameId, String playerId, KickReason reason) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomRepository.findById(gameId);
            if (room == null || room.players().stream().noneMatch(player -> player.playerId().equals(playerId))) {
                return;
            }
            getKickedPlayers(gameId).put(playerId, reason);
            getNameSuggestions(room.gameId()).remove(playerId);
            offeredByGame.computeIfAbsent(room.gameId(), id -> new HashMap<>()).remove(playerId);
            var remaining = room.players().stream().filter(player -> !player.playerId().equals(playerId)).toList();
            if (remaining.isEmpty()) {
                deleteRoom(gameId);
                return;
            }
            String nextHost = room.hostPlayerId().equals(playerId)
                    ? remaining.getFirst().playerId()
                    : room.hostPlayerId();
            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), nextHost, remaining, room.status(),
                    room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(),
                    room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRobotNames(updated);
            publishRoomUpdated(updated);
            accessRevoker.revokePlayer(gameId, playerId, true);
            coordinator.publishAfterSuccess(() -> roomEventPublisher.publishPlayerKicked(gameId, playerId, reason));
        });
    }

    /** Frees the player's seat, robot and start tile, and tells the lobby their robot name is free. */
    private GameRoom removePlayer(GameRoom room, String playerId) {
        getNameSuggestions(room.gameId()).remove(playerId);
        offeredByGame.computeIfAbsent(room.gameId(), id -> new HashMap<>()).remove(playerId);
        var remaining = room.players().stream().filter(player -> !player.playerId().equals(playerId)).toList();
        GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), remaining, room.status(), room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
        roomRepository.save(updated);
        publishRobotNames(updated);
        publishRoomUpdated(updated);
        return updated;
    }

    private Map<String, KickReason> getKickedPlayers(UUID gameId) {
        return kickedByGame.computeIfAbsent(gameId, id -> new HashMap<>());
    }

    public GameRoom selectRobot(UUID gameId, String playerId, int avatarId) {
        return coordinator.execute(gameId, () -> {
            if (!ROBOT_IDS.contains(avatarId)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Avatar must be between 1 and 6.");
            }
            GameRoom room = getRoom(gameId, playerId);
            if (room.status() != RoomStatus.WAITING) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Robot cannot be changed after the game has started.");
            }
            boolean avatarTaken = room.players().stream()
                    .anyMatch(player -> player.avatarId() != null
                            && player.avatarId().equals(avatarId)
                            && !player.playerId().equals(playerId));
            if (avatarTaken) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This robot is already selected.");
            }
            var players = room.players().stream()
                    .map(player -> player.playerId().equals(playerId)
                            ? new RoomPlayer(player.playerId(), player.playerName(), avatarId, player.startPosition(), player.robotName())
                            : player)
                    .toList();
            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), players, room.status(), room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    /** Reservation and conflict checking share the same room lock, including game start. */
    public GameRoom selectStart(UUID gameId, String playerId, Position position, String mapId) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            if (mapId == null || !mapId.equals(room.mapId())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "The map changed. Refresh your start selection.");
            }

            return reserveStart(room, playerId, position);
        });
    }

    private GameRoom reserveStart(GameRoom room, String playerId, Position position) {
        if (position != null && !getSpawnPositions(room).contains(position)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a start tile on this map.");
        }

        if (position != null && room.players().stream().anyMatch(player ->
                !player.playerId().equals(playerId) && position.equals(player.startPosition()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This start tile is already selected.");
        }

        var players = room.players().stream().map(player -> player.playerId().equals(playerId)
                ? new RoomPlayer(player.playerId(), player.playerName(), player.avatarId(), position, player.robotName()) : player).toList();

        GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), players,
                room.status(), room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
        roomRepository.save(updated);
        publishRoomUpdated(updated);
        return updated;
    }

    public GameRoom selectMap(UUID gameId, String playerId, String mapId) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            if (!room.hostPlayerId().equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can choose the map.");
            }

            if (mapId != null && mapId.startsWith("custom-") && !mapLayoutService.canSelect(mapId, playerId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Map not found.");
            }

            var layout = mapLayoutService.getLayout(mapId);
            if (layout.mapId().equals(room.mapId())) {
                return room;
            }

            if (GameMap.createFromLayout(layout).getSpawnPositions().size() < room.players().size()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This map has too few start tiles.");
            }

            var players = room.players().stream().map(player ->
                    new RoomPlayer(player.playerId(), player.playerName(), player.avatarId(), null, player.robotName())).toList();
            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), players,
                    room.status(), room.training(), layout.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    public GameRoom setRobotName(UUID gameId, String playerId, String robotName) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            String name = robotName == null ? "" : robotName.strip();
            if (name.isEmpty() || name.codePointCount(0, name.length()) > MAX_ROBOT_NAME_LENGTH) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Robot name must be 1 to " + MAX_ROBOT_NAME_LENGTH + " characters.");
            }
            if (isReservedByAnother(room, playerId, name)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Another robot in this room is already called " + name + ".");
            }

            var players = room.players().stream().map(player -> player.playerId().equals(playerId)
                    ? new RoomPlayer(player.playerId(), player.playerName(), player.avatarId(), player.startPosition(), name) : player).toList();
            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), players,
                    room.status(), room.training(), room.mapId(), room.maxPlayers(), room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            getNameSuggestions(gameId).remove(playerId);
            publishRobotNames(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    public String suggestRobotName(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            var suggestions = getNameSuggestions(gameId);
            String ownName = room.players().stream().filter(player -> player.playerId().equals(playerId))
                    .findFirst().orElseThrow().robotName();
            List<String> free = RobotNamePool.NAMES.stream()
                    .filter(name -> !isReservedByAnother(room, playerId, name)
                            && !name.equalsIgnoreCase(ownName)
                            && !name.equals(suggestions.get(playerId)))
                    .toList();

            Set<String> offered = offeredByGame.computeIfAbsent(gameId, id -> new HashMap<>())
                    .computeIfAbsent(playerId, id -> new HashSet<>());
            List<String> fresh = free.stream().filter(name -> !offered.contains(name)).toList();
            if (fresh.isEmpty()) {
                offered.clear();
                fresh = free;
            }
            String suggestion = fresh.get(random.nextInt(fresh.size()));
            offered.add(suggestion);
            suggestions.put(playerId, suggestion);
            publishRobotNames(room);
            return suggestion;
        });
    }

    /** Tells everyone in the lobby which robot names are saved or offered, so no two players end up with the same one. */
    private void publishRobotNames(GameRoom room) {
        var reservedNames = List.copyOf(getReservedRobotNames(room));
        coordinator.publishAfterSuccess(() -> roomEventPublisher.publishRobotNamesChanged(room.gameId(), reservedNames));
    }

    /** Tells everyone in the room to read the room again, so nobody has to keep asking whether it changed. */
    private void publishRoomUpdated(GameRoom room) {
        coordinator.publishAfterSuccess(() -> {
            roomEventPublisher.publishRoomUpdated(room.gameId());
            // The public list shows player counts and status, so it may have changed too.
            roomEventPublisher.publishPublicRoomsChanged();
        });
    }

    public List<ReservedRobotName> getReservedRobotNames(GameRoom room) {
        return coordinator.execute(room.gameId(), () -> {
            var suggestions = suggestionsByGame.getOrDefault(room.gameId(), Map.of());
            var reserved = new ArrayList<ReservedRobotName>();
            for (RoomPlayer player : room.players()) {
                reserved.add(new ReservedRobotName(player.playerId(), player.robotName()));
                if (suggestions.containsKey(player.playerId())) {
                    reserved.add(new ReservedRobotName(player.playerId(), suggestions.get(player.playerId())));
                }
            }
            return List.copyOf(reserved);
        });
    }

    private Map<String, String> getNameSuggestions(UUID gameId) {
        return suggestionsByGame.computeIfAbsent(gameId, id -> new HashMap<>());
    }

    /** A name is taken when another player has saved it or has it as their pending suggestion. */
    private boolean isReservedByAnother(GameRoom room, String playerId, String name) {
        var suggestions = getNameSuggestions(room.gameId());
        return room.players().stream()
                .filter(player -> !player.playerId().equals(playerId))
                .anyMatch(player -> name.equalsIgnoreCase(player.robotName())
                        || name.equalsIgnoreCase(suggestions.get(player.playerId())));
    }

    private String findDefaultRobotName(List<RoomPlayer> players) {
        return DEFAULT_ROBOT_NAMES.stream()
                .filter(name -> players.stream().noneMatch(player -> name.equalsIgnoreCase(player.robotName())))
                .findFirst()
                .orElseThrow();
    }

    public GameRoom setMaxPlayers(UUID gameId, String playerId, int maxPlayers) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            if (!room.hostPlayerId().equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can change the player limit.");
            }
            if (room.training()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Training roomRepository are solo only.");
            }
            requireValidLimit(maxPlayers);
            if (maxPlayers < room.players().size()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, room.players().size() + " players already joined.");
            }

            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), room.players(),
                    room.status(), room.training(), room.mapId(), maxPlayers, room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    public GameRoom setDeckOptions(UUID gameId, String playerId, Boolean wormInStartingDecks, Boolean trojanHorseInStartingDecks) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = getRoom(gameId, playerId);
            requireWaiting(room);

            if (!room.hostPlayerId().equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can change the starting decks.");
            }

            GameRoom updated = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), room.players(),
                    room.status(), room.training(), room.mapId(), room.maxPlayers(),
                    wormInStartingDecks != null ? wormInStartingDecks : room.wormInStartingDecks(),
                    trojanHorseInStartingDecks != null ? trojanHorseInStartingDecks : room.trojanHorseInStartingDecks());
            roomRepository.save(updated);
            publishRoomUpdated(updated);
            return updated;
        });
    }

    private void requireValidLimit(int maxPlayers) {
        if (maxPlayers < GameRoom.MIN_PLAYERS || maxPlayers > GameRoom.MAX_PLAYERS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Player limit must be between " + GameRoom.MIN_PLAYERS + " and " + GameRoom.MAX_PLAYERS + ".");
        }
    }

    private void requireWaiting(GameRoom room) {
        if (room.status() != RoomStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Setup cannot change after the game has started.");
        }
    }

    public GameRoom getRoomByGameId(UUID gameId) {
        return coordinator.execute(gameId, () -> {
            return roomRepository.findById(gameId);
        });
    }

    private String generateCode() {
        StringBuilder code = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            code.append(CODE_CHARACTERS.charAt(random.nextInt(CODE_CHARACTERS.length())));
        }
        return code.toString();
    }
}
