package com.groupd.roborally.room.controller;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.support.TestBackend;
import com.groupd.roborally.support.InMemoryFinishedPublicRoomRepository;

import com.groupd.roborally.room.service.RoomLifecycleService;

import com.groupd.roborally.room.model.RobotNamePool;

import com.groupd.roborally.game.model.Position;

import com.groupd.roborally.security.JwtMockFactory;

import com.groupd.roborally.game.service.ActiveGameStatus;
import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.room.service.PublicRoomService;
import com.groupd.roborally.room.service.DefaultPublicRoomService;
import com.groupd.roborally.room.service.RoomService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class RoomControllerTests {
        private MockMvc mvc;
        private RoomService service;
        private GameService gameService;
        private PublicRoomService publicRoomService;
        private SimpMessagingTemplate messagingTemplate;
        private final String hostId = "host-123";
        private final String guestId = "guest-456";

        private String currentMockSubject;

        @BeforeEach
        void setUp() {
                messagingTemplate = mock(SimpMessagingTemplate.class);
                service = TestBackend.createRoomService(new DefaultMapLayoutService(), messagingTemplate);
                publicRoomService = new DefaultPublicRoomService(service, COORDINATOR, null,
                        new InMemoryFinishedPublicRoomRepository());
                gameService = mock(GameService.class);

                HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
                        @Override
                        public boolean supportsParameter(MethodParameter parameter) {
                                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                        }

                        @Override
                        public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                                      NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                                return JwtMockFactory.createJwt(currentMockSubject);
                        }
                };

                mvc = MockMvcBuilders.standaloneSetup(new RoomController(service, publicRoomService, new RoomLifecycleService(service, gameService, publicRoomService, COORDINATOR)))
                        .setCustomArgumentResolvers(principalResolver)
                        .build();
        }

        @Test
        void rejectsNonIntegerCoordinatesWithoutChangingTheReservation() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;
                service.selectStart(room.gameId(), hostId, new Position(1, 8), room.mapId());

                for (String position : new String[] {
                        "{\"x\":1.9,\"y\":1}", "{\"x\":1,\"y\":1.9}",
                        "{\"x\":2147483648,\"y\":1}", "{\"y\":3}",
                        "{\"x\":null,\"y\":3}", "{\"x\":\"1\",\"y\":1}", "[]"
                }) {
                        mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"mapId\":\"extra-crispy\",\"position\":" + position + "}"))
                                .andExpect(status().isBadRequest());
                }

                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(jsonPath("$.players[0].startPosition.y").value(8));

                mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"extra-crispy\",\"position\":null}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.players[0].startPosition").isEmpty());
        }

        @Test
        void startSelectionEndpointUsesAuthenticatedIdentityAndSerializesCoordinates() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"extra-crispy\",\"position\":{\"x\":1,\"y\":8},\"playerId\":\"guest-456\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.mapId").value("extra-crispy"))
                        .andExpect(jsonPath("$.players[0].startPosition.y").value(8))
                        .andExpect(jsonPath("$.players[1].startPosition").isEmpty());

                currentMockSubject = guestId;
                mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"extra-crispy\",\"position\":{\"x\":1,\"y\":8}}"))
                        .andExpect(status().isConflict());
                mvc.perform(post("/api/games/" + room.gameId() + "/map")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"extra-crispy\"}"))
                        .andExpect(status().isForbidden());
        }

        @Test
        void verifyRoomLifecycleEndpointsReturnUpdatedState() throws Exception {
                var room = service.createRoom("Host", hostId, false, 2);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                service.selectRobot(room.gameId(), hostId, 1);
                service.selectRobot(room.gameId(), guestId, 2);
                service.selectStart(room.gameId(), hostId, new Position(1, 8), room.mapId());
                service.selectStart(room.gameId(), guestId, new Position(1, 1), room.mapId());

                currentMockSubject = hostId;

                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WAITING"));
                mvc.perform(get("/api/games/active"))
                        .andExpect(status().isNoContent());

                mvc.perform(post("/api/games/" + room.gameId() + "/start"))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("STARTED"));

                currentMockSubject = guestId;
                mvc.perform(get("/api/games/active"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.gameId").value(room.gameId().toString()))
                        .andExpect(jsonPath("$.playerId").value(guestId))
                        .andExpect(jsonPath("$.status").value("STARTED"));

                currentMockSubject = "outsider-id";
                mvc.perform(get("/api/games/active"))
                        .andExpect(status().isNoContent());

                currentMockSubject = guestId;
                mvc.perform(post("/api/games/join").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Guest\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.status").value("STARTED"));

                currentMockSubject = "outsider-id";
                mvc.perform(post("/api/games/join").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Outsider\"}"))
                        .andExpect(status().isConflict());

                currentMockSubject = hostId;
                mvc.perform(post("/api/games/" + room.gameId() + "/leave"))
                        .andExpect(status().isNoContent());

                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(status().isNotFound());
        }

        @Test
        void verifyTheHostKicksAGuestWhoIsThenToldWhy() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/kick").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerId\":\"" + guestId + "\",\"reason\":\"INACTIVE\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.players.length()").value(1))
                        .andExpect(jsonPath("$.players[0].playerId").value(hostId));
                // A kick mid-game takes the robot off the board as well.
                verify(gameService).removePlayer(room.gameId(), guestId);

                currentMockSubject = guestId;
                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.error").value("KICKED"))
                        .andExpect(jsonPath("$.reason").value("INACTIVE"));
        }

        @Test
        void kickWithoutAReasonAndRejectsBadRequests() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = hostId;
                String kick = "/api/games/" + room.gameId() + "/kick";

                for (String body : new String[] { "{}", "{\"playerId\":\" \"}", "{\"playerId\":\"" + guestId + "\",\"reason\":\"RUDE\"}" }) {
                        mvc.perform(post(kick).contentType(MediaType.APPLICATION_JSON).content(body))
                                .andExpect(status().isBadRequest());
                }
                mvc.perform(post(kick).contentType(MediaType.APPLICATION_JSON).content("{\"playerId\":\"" + hostId + "\"}"))
                        .andExpect(status().isBadRequest());

                mvc.perform(post(kick).contentType(MediaType.APPLICATION_JSON).content("{\"playerId\":\"" + guestId + "\"}"))
                        .andExpect(status().isOk());
                currentMockSubject = guestId;
                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.error").value("KICKED"))
                        .andExpect(jsonPath("$.reason").isEmpty());
        }

        @Test
        void startRoomRejectsWhenLobbyNotReady() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/start"))
                        .andExpect(status().isConflict());
        }

        @Test
        void onlyAnExplicitConfirmationAllowsAssignmentsInAnIncompleteBattleRoom() throws Exception {
                var room = service.createRoom("Host", hostId, false, 2);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = hostId;
                String start = "/api/games/" + room.gameId() + "/start";

                mvc.perform(post(start))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.code").value("INCOMPLETE_SELECTIONS"));
                mvc.perform(post(start).contentType(MediaType.APPLICATION_JSON).content("{\"playerId\":\"guest\"}"))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.code").value("INCOMPLETE_SELECTIONS"));
                mvc.perform(post(start).contentType(MediaType.APPLICATION_JSON).content("{\"autoAssignMissing\":false}"))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.code").value("INCOMPLETE_SELECTIONS"));
                mvc.perform(post(start).contentType(MediaType.APPLICATION_JSON).content("{broken"))
                        .andExpect(status().isBadRequest());
                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(jsonPath("$.status").value("WAITING"))
                        .andExpect(jsonPath("$.players[0].avatarId").isEmpty())
                        .andExpect(jsonPath("$.players[1].startPosition").isEmpty());
        }

        @Test
        void joinsRoomAndReturnsGuestIdentity() throws Exception {
                var room = service.createRoom("Host", hostId);

                currentMockSubject = guestId;
                mvc.perform(post("/api/games/join").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Guest\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.gameId").value(room.gameId().toString()))
                        .andExpect(jsonPath("$.roomCode").value(room.roomCode()))
                        .andExpect(jsonPath("$.hostPlayerId").value(room.hostPlayerId()))
                        .andExpect(jsonPath("$.playerId").value(guestId))
                        .andExpect(jsonPath("$.status").value("WAITING"))
                        .andExpect(jsonPath("$.players.length()").value(2))
                        .andExpect(jsonPath("$.players[1].playerName").value("Guest"));
        }

        @Test
        void joinRejectsInvalidRequestsAndMissingRooms() throws Exception {
                currentMockSubject = guestId;
                for (String body : new String[] { "{}", "null", "{broken", "{\"roomCode\":\"ABC234\"}" }) {
                        mvc.perform(post("/api/games/join").contentType(MediaType.APPLICATION_JSON).content(body))
                                .andExpect(status().isBadRequest());
                }
                mvc.perform(post("/api/games/join").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"ABC234\",\"playerName\":\"Guest\"}"))
                        .andExpect(status().isNotFound());
        }

        @Test
        void returnsCreatedRoomUsingTheFrontendContract() throws Exception {
                currentMockSubject = hostId;
                mvc.perform(post("/api/games")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerName\":\"Guest_1234\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.gameId").isString())
                        .andExpect(jsonPath("$.roomCode").isString())
                        .andExpect(jsonPath("$.playerId").value(hostId))
                        .andExpect(jsonPath("$.hostPlayerId").value(hostId))
                        .andExpect(jsonPath("$.status").value("WAITING"))
                        .andExpect(jsonPath("$.players.length()").value(1))
                        .andExpect(jsonPath("$.players[0].playerName").value("Guest_1234"));
        }

        @Test
        void rejectsMissingBlankAndMalformedInput() throws Exception {
                currentMockSubject = hostId;
                for (String body : new String[] { "{}", "{\"playerName\":\"   \"}", "null", "{broken" }) {
                        mvc.perform(post("/api/games").contentType(MediaType.APPLICATION_JSON).content(body))
                                .andExpect(status().isBadRequest());
                }
        }

        @Test
        void startSelectionReportsOccupancy() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"extra-crispy\",\"position\":{\"x\":0,\"y\":3}}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.players[0].startPosition.y").value(3))
                        .andExpect(jsonPath("$.startBoardConfig[?(@.y == 3)].occupyingPlayerId").value(hostId));
        }

        @Test
        void selectionsWithoutAMapIdAreRejected() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"x\":1,\"y\":1}"))
                        .andExpect(status().isConflict());
        }
    @Test
    void selectStartReturnsUpdatedRoom() throws Exception {
        var room = service.createRoom("Host", hostId);
        currentMockSubject = hostId;
        mvc.perform(post("/api/games/" + room.gameId() + "/start-tile")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"mapId\":\"extra-crispy\",\"position\":{\"x\":1,\"y\":1}}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players[0].startPosition.x").value(1))
                .andExpect(jsonPath("$.players[0].startPosition.y").value(1));
    }

    @Test
    void verifyVisibilityIsSavedAndIncludedInRoomResponses() throws Exception {
        var room = service.createRoom("Host", hostId);
        currentMockSubject = hostId;
        mvc.perform(get("/api/games/" + room.gameId()))
                .andExpect(jsonPath("$.publicRoom").value(false));
        mvc.perform(put("/api/games/" + room.gameId() + "/visibility")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"publicRoom\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicRoom").value(true))
                .andExpect(jsonPath("$.roomCode").value(room.roomCode()));
        mvc.perform(get("/api/games/" + room.gameId()))
                .andExpect(jsonPath("$.publicRoom").value(true));
        mvc.perform(put("/api/games/" + room.gameId() + "/visibility")
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/games/" + room.gameId() + "/visibility")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"publicRoom\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicRoom").value(false));
        mvc.perform(get("/api/games/public")).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void listsAndJoinsPublicRooms() throws Exception {
        currentMockSubject = hostId;
        String publicRoomJson = mvc.perform(post("/api/games")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"playerName\":\"Host\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mapId").value("extra-crispy"))
                .andExpect(jsonPath("$.startBoardConfig.length()").value(6))
                .andReturn().getResponse().getContentAsString();
        String gameId = com.jayway.jsonpath.JsonPath.read(publicRoomJson, "$.gameId");
        mvc.perform(put("/api/games/" + gameId + "/visibility")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"publicRoom\":true}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/games/public"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].gameId").value(gameId))
                .andExpect(jsonPath("$[0].roomName").value("Host's battle room"))
                .andExpect(jsonPath("$[0].hostPlayerName").value("Host"))
                .andExpect(jsonPath("$[0].playerCount").value(1))
                .andExpect(jsonPath("$[0].maxPlayers").value(6))
                .andExpect(jsonPath("$[0].status").value("OPEN"))
                .andExpect(jsonPath("$[0].mine").value(true))
                .andExpect(jsonPath("$[0].roomCode").doesNotExist());

        currentMockSubject = guestId;
        mvc.perform(post("/api/games/public/" + gameId + "/join")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"playerName\":\"Guest\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.playerId").value(guestId))
                .andExpect(jsonPath("$.mapId").value("extra-crispy"))
                .andExpect(jsonPath("$.players.length()").value(2));
    }

    @Test
    void startedPublicRoomCanBeRejoinedUntilTheHostLeaves() throws Exception {
        var room = service.createRoom("Host", hostId, false, 2);
        var gameId = room.gameId();
        var publicGame = "/api/games/public/" + gameId;
        publicRoomService.setVisibility(gameId, hostId, true);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        currentMockSubject = "outsider";
        mvc.perform(get("/api/games/public"))
                .andExpect(jsonPath("$[0].status").value("FULL"))
                .andExpect(jsonPath("$[0].mine").value(false));
        mvc.perform(get(publicGame + "/rejoin")).andExpect(status().isForbidden());

        currentMockSubject = guestId;
        mvc.perform(get(publicGame + "/rejoin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WAITING"));

        service.selectRobot(gameId, hostId, 1);
        service.selectRobot(gameId, guestId, 2);
        var spawns = service.createGameMap(room).getSpawnPositions();
        service.selectStart(gameId, hostId, spawns.get(0), room.mapId());
        service.selectStart(gameId, guestId, spawns.get(1), room.mapId());
        service.startRoom(gameId, hostId);

        mvc.perform(get("/api/games/public"))
                .andExpect(jsonPath("$[0].status").value("STARTED"))
                .andExpect(jsonPath("$[0].mine").value(true));
        mvc.perform(get(publicGame + "/rejoin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("STARTED"))
                .andExpect(jsonPath("$.playerId").value(guestId));

        currentMockSubject = "outsider";
        mvc.perform(post(publicGame + "/join").contentType(MediaType.APPLICATION_JSON).content("{\"playerName\":\"Late\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.roomStatus").value("STARTED"));

        currentMockSubject = hostId;
        mvc.perform(post("/api/games/" + gameId + "/leave")).andExpect(status().isNoContent());
        mvc.perform(get("/api/games/public"))
                .andExpect(jsonPath("$[0].status").value("FINISHED"))
                .andExpect(jsonPath("$[0].mine").value(false));
        mvc.perform(get(publicGame + "/rejoin"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.roomStatus").value("FINISHED"));
        mvc.perform(post(publicGame + "/join").contentType(MediaType.APPLICATION_JSON).content("{\"playerName\":\"Late\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.roomStatus").value("FINISHED"));
    }

        @Test
        void verifyGuestLeavingRemovesOnlyTheirRobot() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = guestId;

                mvc.perform(post("/api/games/" + room.gameId() + "/leave"))
                        .andExpect(status().isNoContent());

                verify(gameService).removePlayer(room.gameId(), guestId);
                verify(gameService, never()).endGame(room.gameId());
                currentMockSubject = hostId;
                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.players.length()").value(1));
        }

        @Test
        void verifyHostLeavingEndsTheGame() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/leave"))
                        .andExpect(status().isNoContent());

                verify(gameService).endGame(room.gameId());
                verify(gameService, never()).removePlayer(room.gameId(), hostId);
        }

        @Test
        void verifyRobotSelectionEndpointUsesAuthenticatedIdentity() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = guestId;

                mvc.perform(post("/api/games/" + room.gameId() + "/robot")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"avatarId\":4}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.playerId").value(guestId))
                        .andExpect(jsonPath("$.players[0].avatarId").isEmpty())
                        .andExpect(jsonPath("$.players[1].avatarId").value(4));
        }

        @Test
        void verifyRobotNameEndpointRenamesOnlyTheAuthenticatedPlayersRobot() throws Exception {
                var room = service.createRoom("Host", hostId);
                service.joinRoom(room.roomCode(), "Guest", guestId);
                currentMockSubject = guestId;
                // Joining already told the lobby; only count the rename below.
                clearInvocations(messagingTemplate);

                mvc.perform(put("/api/games/" + room.gameId() + "/robot-name")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"robotName\":\" Smash Bot \"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.players[0].robotName").value("Hammer Bot"))
                        .andExpect(jsonPath("$.players[1].playerName").value("Guest"))
                        .andExpect(jsonPath("$.players[1].robotName").value("Smash Bot"));
                verify(messagingTemplate).convertAndSend(eq("/topic/game/" + room.gameId() + "/robot-names"), anyList());
                mvc.perform(put("/api/games/" + room.gameId() + "/robot-name")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"robotName\":\"   \"}"))
                        .andExpect(status().isBadRequest());
                mvc.perform(put("/api/games/" + room.gameId() + "/robot-name")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"robotName\":\"HAMMER BOT\"}"))
                        .andExpect(status().isConflict());
        }

        @Test
        void suggestedNamesComeFromTheSharedPoolAndAreBroadcastToTheLobby() throws Exception {
                var room = service.createRoom("Host", hostId);
                String topic = "/topic/game/" + room.gameId() + "/robot-names";
                currentMockSubject = guestId;
                mvc.perform(post("/api/games/join")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Guest\"}"))
                        .andExpect(status().isOk());

                var result = mvc.perform(post("/api/games/" + room.gameId() + "/robot-name/suggestion"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.robotName").isString())
                        .andReturn();
                String suggestion = com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(), "$.robotName");
                assertTrue(RobotNamePool.NAMES.contains(suggestion));

                currentMockSubject = hostId;
                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(jsonPath("$.reservedRobotNames[0].robotName").value("Hammer Bot"))
                        .andExpect(jsonPath("$.reservedRobotNames[2].playerId").value(guestId))
                        .andExpect(jsonPath("$.reservedRobotNames[2].robotName").value(suggestion));
                mvc.perform(put("/api/games/" + room.gameId() + "/robot-name")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"robotName\":\"" + suggestion + "\"}"))
                        .andExpect(status().isConflict());

                currentMockSubject = guestId;
                mvc.perform(post("/api/games/" + room.gameId() + "/leave")).andExpect(status().isNoContent());
                // Join, suggestion and leave each tell the lobby.
                verify(messagingTemplate, times(3)).convertAndSend(eq(topic), anyList());
        }

        @Test
        void verifyHostCanSwitchTheMap() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(post("/api/games/" + room.gameId() + "/map")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"mapId\":\"burnout\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.mapId").value("burnout"))
                        .andExpect(jsonPath("$.startBoardConfig.length()").value(6));
        }

        @Test
        void verifyHostSetsThePlayerLimitAndFullRoomsReturnARoomFullError() throws Exception {
                var room = service.createRoom("Host", hostId);
                currentMockSubject = hostId;

                mvc.perform(get("/api/games/" + room.gameId()))
                        .andExpect(jsonPath("$.maxPlayers").value(6));
                mvc.perform(put("/api/games/" + room.gameId() + "/max-players")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                        .andExpect(status().isBadRequest());
                mvc.perform(put("/api/games/" + room.gameId() + "/max-players")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"maxPlayers\":2}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.maxPlayers").value(2));

                currentMockSubject = guestId;
                mvc.perform(post("/api/games/join")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Guest\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.maxPlayers").value(2));

                currentMockSubject = "late";
                mvc.perform(post("/api/games/join")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"roomCode\":\"" + room.roomCode() + "\",\"playerName\":\"Late\"}"))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.error").value("ROOM_FULL"))
                        .andExpect(jsonPath("$.message").value("This room is full (2 / 2)."))
                        .andExpect(jsonPath("$.playerCount").value(2))
                        .andExpect(jsonPath("$.maxPlayers").value(2));

                currentMockSubject = hostId;
                mvc.perform(put("/api/games/" + room.gameId() + "/visibility")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"publicRoom\":true}"))
                        .andExpect(status().isOk());
                mvc.perform(get("/api/games/public"))
                        .andExpect(jsonPath("$[0].playerCount").value(2))
                        .andExpect(jsonPath("$[0].maxPlayers").value(2));
                currentMockSubject = "late";
                mvc.perform(post("/api/games/public/" + room.gameId() + "/join")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerName\":\"Late\"}"))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.error").value("ROOM_FULL"));
        }

        @Test
        void createRoomUsesTheChosenPlayerLimit() throws Exception {
                currentMockSubject = hostId;
                mvc.perform(post("/api/games")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerName\":\"Host\",\"maxPlayers\":4}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.maxPlayers").value(4));
                mvc.perform(post("/api/games")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerName\":\"Host\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.maxPlayers").value(6));
                mvc.perform(post("/api/games")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"playerName\":\"Host\",\"maxPlayers\":7}"))
                        .andExpect(status().isBadRequest());
        }

        @Test
        void activeListReturnsMultipleOngoingGamesWithPausedSoonestFirstAndExcludesFinishedGames() throws Exception {
                var pausedLater = service.createRoom("Host", hostId, false, 2);
                service.joinRoom(pausedLater.roomCode(), "Guest", guestId);
                service.selectRobot(pausedLater.gameId(), hostId, 1);
                service.selectRobot(pausedLater.gameId(), guestId, 2);
                service.selectStart(pausedLater.gameId(), hostId, new Position(1, 8), pausedLater.mapId());
                service.selectStart(pausedLater.gameId(), guestId, new Position(1, 1), pausedLater.mapId());
                service.startRoom(pausedLater.gameId(), hostId);

                var pausedSooner = service.createRoom("Host", hostId, false, 2);
                service.joinRoom(pausedSooner.roomCode(), "Guest", guestId);
                service.selectRobot(pausedSooner.gameId(), hostId, 1);
                service.selectRobot(pausedSooner.gameId(), guestId, 2);
                service.selectStart(pausedSooner.gameId(), hostId, new Position(1, 8), pausedSooner.mapId());
                service.selectStart(pausedSooner.gameId(), guestId, new Position(1, 1), pausedSooner.mapId());
                service.startRoom(pausedSooner.gameId(), hostId);

                var trainingRun = service.createRoom("Host", hostId, true);
                service.startRoom(trainingRun.gameId(), hostId);

                var finishedGame = service.createRoom("Host", hostId, true);
                service.startRoom(finishedGame.gameId(), hostId);

                Instant soonerResume = Instant.now().plusSeconds(120);
                Instant laterResume = Instant.now().plusSeconds(600);
                when(gameService.getActiveGameStatus(pausedLater.gameId()))
                        .thenReturn(new ActiveGameStatus(false, true, laterResume));
                when(gameService.getActiveGameStatus(pausedSooner.gameId()))
                        .thenReturn(new ActiveGameStatus(false, true, soonerResume));
                when(gameService.getActiveGameStatus(trainingRun.gameId()))
                        .thenReturn(new ActiveGameStatus(false, false, null));
                when(gameService.getActiveGameStatus(finishedGame.gameId()))
                        .thenReturn(new ActiveGameStatus(true, false, null));

                currentMockSubject = hostId;
                mvc.perform(get("/api/games/active/list"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.length()").value(3))
                        .andExpect(jsonPath("$[0].gameId").value(pausedSooner.gameId().toString()))
                        .andExpect(jsonPath("$[0].paused").value(true))
                        .andExpect(jsonPath("$[0].pauseEndsAtEpochMs").value(soonerResume.toEpochMilli()))
                        .andExpect(jsonPath("$[0].training").value(false))
                        .andExpect(jsonPath("$[1].gameId").value(pausedLater.gameId().toString()))
                        .andExpect(jsonPath("$[1].paused").value(true))
                        .andExpect(jsonPath("$[1].pauseEndsAtEpochMs").value(laterResume.toEpochMilli()))
                        .andExpect(jsonPath("$[2].gameId").value(trainingRun.gameId().toString()))
                        .andExpect(jsonPath("$[2].paused").value(false))
                        .andExpect(jsonPath("$[2].training").value(true));

                // Backward-compatible /active endpoint prioritizes the soonest-resuming paused game.
                mvc.perform(get("/api/games/active"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.gameId").value(pausedSooner.gameId().toString()))
                        .andExpect(jsonPath("$.paused").value(true))
                        .andExpect(jsonPath("$.pauseEndsAtEpochMs").value(soonerResume.toEpochMilli()));

                currentMockSubject = "outsider";
                mvc.perform(get("/api/games/active/list"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.length()").value(0));
        }
}
