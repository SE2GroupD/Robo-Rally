# Backend Architecture and Refactoring Guide

## Purpose and scope

RoboRally is a server-authoritative Spring Boot monolith using Java 21.
The server owns rules, card dealing, accepted programs, movement, round
resolution and victory. Clients submit intentions and render server results;
client animations never advance authoritative state.

The deployment target is one backend process. Rooms and active sessions live
in memory and are lost on restart. Database recovery, multiple backend
instances, new game mechanics and framework upgrades are outside this refactor.
Existing database configuration does not make active games persistent.

This guide distinguishes the current implementation from the target architecture.
It is a migration contract, not a claim that every target guarantee exists today.

## Current implementation

Step 2 is complete: production code and tests are grouped into feature packages.
This is a structural migration only; class names, endpoints, payloads and game
behavior are unchanged. Spring still scans from com.groupd.roborally. The health
controller lives in controller, security configuration in security, and runtime wiring
in config. Empty repository/entity scan packages in the existing database
configuration remain unchanged; no persistent entities were introduced.

| Area                | Current implementation                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| REST transport      | RoomController, GameController, MapLayoutController, HealthController                                                                                  |
| Room lifecycle      | DefaultRoomService owns lobby operations; RoomLifecycleService coordinates leave/kick with the active game                                             |
| Game coordination   | GameApplicationService uses GameSessionRepository, creates sessions lazily and invokes GameEngine                                                      |
| Rules and state     | GameSession, GameMap, RoundResolution, MovementResolver, PriorityResolver, PlayerMat and Robot                                                         |
| Maps                | MapLayoutService / DefaultMapLayoutService plus ClasspathMapCatalogRepository, MapDefinitionValidator, MapLayoutAssembler and MapLayoutValidator       |
| WebSocket transport | WebSocketConfig and GameWebSocketController                                                                                                            |
| Game notifications  | GameEventPublisher / StompGameEventPublisher: legacy readiness plus revisioned public state                                                            |
| WebSocket access    | StompInboundInterceptor, StompRoomAccessRegistry and RoomAccessRevoker; subscription receipts confirm broker registration                              |
| Other notifications | RoomEventPublisher port implemented by StompRoomEventPublisher                                                                                         |
| Storage             | RoomRepository and GameSessionRepository have in-memory adapters; public-listing metadata and name/kick bookkeeping remain transient application state |
| Queries             | GameSnapshotFactory captures immutable application result DTOs; GameStateMapper and RoundReplayMapper own API conversion                               |

RoomCoordinator is the shared per-room boundary for room, public-listing and game
operations. Membership checks, lazy session creation, engine execution and snapshot
capture run under the same room lock. RoomLifecycleService joins room/session cleanup
into one operation. Only new room-code allocation retains a short service monitor;
existing rooms can execute independently.

GameSession stores immutable RoundReplay domain values. RoundReplayMapper creates
the existing RoundReplayResponse at the API boundary. Domain packages no longer
import Spring, Jackson or API classes. Room application services still contain
transport-specific room errors for compatibility. These require a separate error-boundary cleanup; game use cases no longer import API types.
The backend publishes full public game snapshots. The frontend consumes revisioned game updates and recovers its private hand through authenticated snapshots. Room/lobby polling remains because room metadata has no revisioned stream.

### Changes delivered so far

- Ready commands delegate from the controller to GameApplicationService, which updates
  the session and then invokes GameEventPublisher outside the room coordination lock.
- The STOMP adapter preserves the ready-status topic and PlayerReadyEventResponse payload.
- Removing a player also clears readiness.
- Submitted register lists are defensively copied.
- Step 3 replaces replay DTOs in domain state with immutable replay values.
- Room domain exceptions are plain Java exceptions; RoomController retains the
  existing status codes and error bodies.
- BoardJsonMapperConfigurer and BoardJsonConfig own Jackson compatibility outside the domain,
  including legacy aliases, lowercase board kinds and omitted null tile fields.
  ClasspathMapCatalogRepository uses the same boundary with strict resource properties.
- CatalogDefinitions is a domain value rather than a nested loader result, so
  map validation no longer depends on the infrastructure loader.
- Step 4 extracts GameEngine, injected room/session repositories, room event
  publication and RoomLifecycleService. GameApplicationService and DefaultRoomService
  provide the game and room service implementations.
- GameSnapshotFactory captures application result DTOs while holding the room coordination lock.
  Controllers map them to transport DTOs only after the application returns.

Publication is currently best effort, not atomic with the state update. Failure
does not roll back accepted state. Concurrent notifications may arrive out of
order. Revisioned game snapshots support reconciliation in the frontend.
Step 5 captures immutable notification data during the operation and publishes only
after the outermost successful operation releases its lock. Publisher failures are
logged individually and do not fail accepted commands or prevent later notifications.
There is no retry queue or rollback of state. An authenticated recovery snapshot supplies current public state and only the caller's private hand.

## Naming conventions and standards

These rules apply to new code and refactoring throughout the backend. Keep
names aligned with [domainModel.md](../domainModel.md) and the responsibility
mapping below. Rename the Java declaration, source filename, matching tests,
imports, configuration and documentation together.

### 1. Classes and interfaces

Use PascalCase nouns that describe the core responsibility: GameRoom, Robot,
GameSession, GameMap and PlayerMat. One public top-level type belongs in a
matching .java file. Interfaces name contracts without an I prefix.
Implementations identify their role or mechanism: DefaultRoomService,
DefaultPublicRoomService, GameApplicationService, InMemoryRoomRepository and
StompGameEventPublisher. Avoid generic Impl suffixes.

GameMap represents the entire playable map; physical game-board definitions
remain BoardTemplate/PlacedBoard. PlayerMat owns the hand, draw pile, discard
pile and registers. ActivationStep names the substeps of register activation,
not the conceptual round's programming and activation phases.

### 2. Methods

Use camelCase and start authored method names with a verb:
findRoomById, getPlayerMat, calculateTurnOrder, applyProgrammingCards,
validateProgram, handlePlayerReady and publishPlayerKicked.

Use get for required retrieval, find for potentially absent results, create
for construction, mapTo for representation conversion and publish for outbound
notifications. Predicates may start with is, has or can; haveAllPlayersSubmitted
is also a predicate. Keep established absence/error semantics during renames.

Exceptions are constructors, generated record accessors such as playerId(),
and signatures required by Java, Spring or another external API (for example
preSend). Record components and enum values are public data contracts where
serialized: do not rename them merely to change internal code style.
Bean factory methods start with create; preserve existing bean identifiers
explicitly when renaming factory methods.

Tests use verb-led behavior names; test fixtures use descriptive factory or
query names. Rename associated test classes when their subject type changes.

### 3. Variables and fields

Use descriptive camelCase names: maxPlayers, currentRound, isReady,
robotPosition, roomRepository and gameService. Prefer robot or player to r or p
in lambdas. Conventional coordinates x/y and short loop indices are acceptable
when their meaning is immediately clear. Do not change JSON field names,
resource keys or external configuration properties as a side effect.

### 4. Constants

Use UPPER_SNAKE_CASE for static final value constants, such as REGISTER_COUNT,
HAND_SIZE and MAX_PLAYERS. Enum values follow the same style. A static nested
class is a type, not a value constant.

### 5. Packages and application identity

Use lowercase package-by-feature names rooted at com.groupd.roborally:
game, room and maps, with controller, service, repository, model and dto
subpackages. Use mapper, messaging, validation and exception for those specific
responsibilities rather than putting unrelated classes into a generic layer. Keep security and configuration responsibilities explicit.
The launcher is RoboRallyApplication and Maven coordinates are
com.groupd:roborally. Docker continues to run app.jar.

### 6. Layer suffixes

| Role                                    | Naming rule                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| Controllers                             | *Controller                                                                         |
| Application services                    | *Service; use descriptive implementations such as DefaultRoomService                |
| Repository contracts/adapters           | *Repository; adapters identify storage, e.g. InMemoryGameSessionRepository          |
| API transfer types                      | *Request for input; *Response for all output and nested response objects            |
| Application query transfer types        | *ResultResponse; no Jackson annotations or dependency on public API representations |
| Database entities                       | *Entity, if persistence is introduced                                               |
| Mappers, factories and event publishers | *Mapper, *Factory and *EventPublisher                                               |
| Domain values and internal commands     | Responsibility-based nouns, e.g. RoundReplay, RobotSnapshot and ProgramSubmission   |

Pushed notifications use the EventResponse suffix: PlayerReadyEventResponse and
PlayerKickedEventResponse. Domain objects do not acquire Entity suffixes simply
because they represent game state.

### 7. WebSocket and STOMP destinations

Client commands use /app/game/{roomId}/…; server broadcasts use
/topic/game/{roomId}/…. Keep endpoint suffixes descriptive and kebab-case.

| Purpose              | Destination                       |
| -------------------- | --------------------------------- |
| Ready command        | /app/game/{roomId}/player-ready   |
| Ready notification   | /topic/game/{roomId}/ready-status |
| Kick notification    | /topic/game/{roomId}/kicked       |
| Reserved robot names | /topic/game/{roomId}/robot-names  |

The roomId placeholder denotes the existing shared room/game UUID. Existing
REST paths and JSON gameId fields retain their names. The SockJS endpoint and
message payloads are unchanged. The naming pass updates backend publishers and
frontend subscribers together; there is no dual publication to legacy room
topics. Deploy the corresponding frontend and backend together.

## Target responsibilities and dependency rules

SRP means one reason to change, not one method per class. Extract behavior when
its rules or dependencies change independently.

| Role                      | Owns                                                                                       | Must not own                                         |
| ------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| REST/WebSocket controller | Input binding, authenticated identity, transport validation and error translation          | Game rules, state storage or broadcast orchestration |
| GameApplicationService    | Use-case authorization, coordination, engine invocation, snapshot creation and publication | Movement or card rules                               |
| DefaultRoomService        | Membership, host, lobby configuration and room lifecycle                                   | Round resolution or messaging                        |
| GameEngine                | Rule execution through focused rule components and domain results                          | Spring, HTTP, STOMP, repositories or DTOs            |
| GameSession               | Live game state and its invariants                                                         | Transport representations                            |
| Repository adapters       | Lookup, insertion and removal of rooms/sessions                                            | Gameplay or authorization                            |
| Event publisher adapter   | Destination selection and message serialization                                            | Deciding whether a command is legal                  |
| DTO mappers               | Public and player-specific representations                                                 | State mutation                                       |
| Map catalog               | Resource loading, validation and immutable course definitions                              | Live session mutation                                |

GameEngine is a target orchestration role, not a replacement giant class.
Reuse MovementResolver, PriorityResolver and other focused rule components.
Structural work does not add mechanics. SPAM, Worm and Trojan Horse damage cards, rebooting and board lasers
(described under "Damage, rebooting and board lasers") are the exception and are
specified by their own user stories.

Use constructor injection for Spring-managed collaborators. Define interfaces
at meaningful boundaries such as storage and event publication; do not create
an interface for every implementation. Construct ordinary domain objects with
new when appropriate.

The domain must be plain Java with no Spring, HTTP, STOMP, persistence or
transport-DTO imports. Application services depend on domain types and ports.
Infrastructure implements these ports; configuration wires implementations.

```mermaid
flowchart LR
    Client --> API["REST / STOMP controllers"]
    API --> App["Application services"]
    App --> Domain["Pure Java domain"]
    App --> Ports["Repository / publisher ports"]
    Infra["In-memory / STOMP adapters"] -. implements .-> Ports
    Config["Spring configuration"] -. wires .-> App
    Config -. wires .-> Infra
```

## Package structure and remaining responsibilities

Use the product root package com.groupd.roborally and the RoboRallyApplication
launcher. The naming pass migrated the scaffold package and Maven coordinates
to com.groupd:roborally. Create only packages with actual responsibilities.

```text
com.groupd.roborally
├── controller              # HealthController
├── game
│   ├── controller          # REST and WebSocket controllers
│   ├── service             # GameService, GameApplicationService, query factory
│   │   └── engine          # Pure Java GameEngine and movement/priority resolvers
│   ├── repository          # GameSessionRepository and its in-memory implementation
│   ├── model               # GameSession, RoundResolution, Robot, PlayerMat, values
│   ├── dto
│   │   ├── request         # Incoming REST and WebSocket commands
│   │   └── response        # HTTP, event and internal result responses
│   ├── mapper              # GameStateMapper and RoundReplayMapper
│   └── messaging           # GameEventPublisher and StompGameEventPublisher
├── room
│   ├── controller          # RoomController
│   ├── service             # Room services, discovery and lifecycle coordination
│   ├── repository          # RoomRepository and InMemoryRoomRepository
│   ├── model               # GameRoom, RoomPlayer, room values
│   ├── dto
│   │   ├── request         # Incoming room commands
│   │   └── response        # Room HTTP responses and notifications
│   ├── exception           # RoomNotFoundException, RoomFullException, PlayerKickedException
│   └── messaging           # RoomEventPublisher and StompRoomEventPublisher
├── maps
│   ├── controller          # MapLayoutController
│   ├── service             # MapLayoutService / DefaultMapLayoutService
│   ├── repository          # ClasspathMapCatalogRepository
│   ├── model               # MapLayout, PlacedBoard and BoardKind
│   │   └── definition      # Catalog/course/board definitions
│   ├── mapper              # MapLayoutAssembler
│   └── validation          # Definition and layout validators
├── security
│   └── messaging           # STOMP identity, access revocation and subscription receipts
└── config
```

The server is the entire Spring Boot application, not an additional layer.
Repository interfaces and implementations share their feature's repository
package, but services inject interfaces. Controllers use services and mappers;
they do not access repositories directly.

Models and the pure service/engine classes remain independent of Spring and
transport. RoundResolution exposes its existing activation operations publicly
so the engine can operate on the model across package boundaries; their behavior
and validation are unchanged. Model access still requires application coordination.

Each feature's dto folder has only request and response subfolders:

- dto.request contains all *Request types, including incoming STOMP commands.
- dto.response contains all output types, including nested response objects.
  All these class and file names end in Response; Dto is not a type suffix.
- *ResultResponse identifies immutable internal service output, such as
  GameStateResultResponse. These types remain serialization-independent.
- *EventResponse identifies pushed notifications, such as
  PlayerReadyEventResponse and PlayerKickedEventResponse.
- Other *Response types describe the public HTTP representation, such as
  GameStateResponse, PlayerHandResponse and RobotStateResponse.

Internal and public responses share a package but remain separate contracts.
Services use ResultResponse types; mappers convert them to public responses,
and messaging adapters construct EventResponse types. Sharing a folder does
not permit services to depend on controllers or public serialization details.
Keep the existing mapping between GameStateResultResponse and GameStateResponse.
Do not create empty DTO subfolders for features that do not need them.
JSON properties, REST routes, STOMP destinations and gameplay are unchanged.

Filenames describe responsibilities: controllers end in Controller, services in
Service and repository contracts/adapters in Repository. ClasspathMapCatalogRepository
replaces the loader name because it reads the catalog and its board/course
definitions from classpath resources. GameEngine and the resolvers retain their
rule-execution names; they are not storage repositories or transport controllers.
MapLayoutAssembler composes definitions and therefore lives in mapper.
No empty package is created solely to satisfy the tree.

| Responsibility             | Current classes / package                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Room operations            | DefaultRoomService, DefaultPublicRoomService, RoomLifecycleService and RoomCoordinator in room.service |
| Game use cases             | GameApplicationService and GameSnapshotFactory in game.service                                         |
| Game rules                 | GameEngine, MovementResolver, PriorityResolver in game.service.engine                                  |
| Game state                 | GameSession, RoundResolution, Robot, PlayerMat in game.model                                           |
| Catalog reading            | ClasspathMapCatalogRepository in maps.repository                                                       |
| Map validation/composition | maps.validation and maps.mapper                                                                        |
| Serialization and wiring   | config; security remains separate                                                                      |

GameEngine, DefaultRoomService and the room/session repository adapters are now
implemented. Domain-to-API DTO references were removed in step 3. GameMap currently
uses map definitions and MapLayoutValidator, while map definitions reuse game
values; this pre-existing dependency cycle must be resolved in the later domain
extraction, not hidden by the new package names.

Preserve one canonical definition of shared value types. Map definitions may
reuse game-domain board values; game-domain logic must not depend on resource
loaders or catalog services. Avoid a generic shared/util package.

## Alignment with the domain model

[domainModel.md](../domainModel.md) is the conceptual model. Code groups related
concepts where they share state and invariants; it does not require one Java
class for every diagram box.

| Model concept                                                  | Current representation and ownership                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User / Lobby                                                   | JWT subject identifies the user; GameRoom is the lobby, managed by DefaultRoomService                                                                                                                                                                                                                    |
| Lobby has zero or one Game                                     | RoomRepository stores the lobby independently; GameSessionRepository creates its active game lazily after start, keyed by the same ID                                                                                                                                                                    |
| Game / Player / Robot                                          | GameSession owns robots and player-specific state keyed by authenticated player ID; RoomPlayer stores lobby identity and selection                                                                                                                                                                       |
| PlayerMat / Hand / DrawPile / DiscardPile / five RegisterSlots | Each player's PlayerMat owns these collections and lock-in state; GameSession retains submitted programs for activation                                                                                                                                                                                  |
| Round / ProgrammingPhase / ActivationPhase                     | GameEngine accepts programming and begins RoundResolution when all required players submit; interactive cards pause activation                                                                                                                                                                           |
| Phase / ActivationStep                                         | The diagram's two phases are round stages; ActivationStep enumerates activation substeps, not the diagram's ProgrammingPhase/ActivationPhase types                                                                                                                                                       |
| Map / StartBoard / GameBoard                                   | MapLayout contains placed board definitions; the Java GameMap is the compiled playable map, not one 10×10 physical board                                                                                                                                                                                 |
| Tile / active objects / checkpoints                            | Existing domain tile values and resolvers implement available mechanics; GameSession tracks each player's checkpoint progress                                                                                                                                                                            |
| Card hierarchy                                                 | Card is a sealed interface: ProgrammingCard (Move, BackUp, Turn, Again, plus PowerUp, an existing card the diagram does not show), SpecialProgrammingCard (WeaselRoutine, SandboxRoutine) and DamageCard (Spam, Worm, TrojanHorse). CardType is only the API identifier of a card; domain code uses Card |
| Laser / PriorityAntenna / Pit                                  | Tile.laser (Laser: direction and beams) fires in the board laser step; reboot tokens (Tile.rebootToken) belong to game boards                                                                                                                                                                            |

The diagram specifies 2–6 players for multiplayer. Solo training is an existing
product exception and remains supported. Board-size definitions and the
nine-card hand/five-register rules are preserved. The conceptual model is left
unchanged; the table records implementation differences explicitly.

GameEngine operates only on an existing GameSession and never loads a lobby or
publishes messages. RoomLifecycleService is the application-level link between
the lobby and its optional game, so a host leave removes the game while a guest
leave removes only that player's state.

## State ownership and lifecycle

The room owns membership, host, map selection and spawn reservations. The session
owns robots, decks, programs, round progress, pending choices and outcome.
The application boundary coordinates changes that affect both.

RoomCoordinator provides one shared boundary for start, game commands, leave and
kick. Commands revalidate membership inside that boundary. Nested service calls for
the same room join the outer operation; cross-room nesting is rejected to prevent
lock-order deadlocks. Repository indexes and outer bookkeeping maps are thread-safe,
and independent rooms can execute concurrently. Lock entries count active and waiting
callers and are removed when neither remains, including after rejected operations.

Session creation remains lazy after start, but ready commands now initialize the
session through the same authorized path as REST commands. Closing a room removes
its session, public-listing metadata, name suggestions and kick history. Leave/kick
finish both membership and game cleanup before notifications are attempted.
The coordinator does not provide transactional rollback if application code throws
after mutation; commands must validate first.

Validate commands before mutation, update state and construct immutable results
under coordination, then release it before network publication. Do not expose
mutable live entities to transport code.

Lifecycle:

1. Create/join a waiting room and configure map, robots and start positions.
2. Start after validating host permissions, player count and spawn availability.
3. Deal cards server-side and accept valid player programs; Again cannot be programmed in the first register.
4. Resolve registers when all required programs have been submitted.
5. Pause for interactive choices and resume after valid responses.
6. Complete the round and return to programming, or finish with an outcome.
7. Explicit leave/kick updates room and session together; closing removes both.

A network disconnect is not an explicit leave. Reconnect retrieves authoritative
state. Preserve existing solo-training and multiplayer rules.

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Transport
    participant A as Application
    participant D as Domain
    participant P as Publisher
    C->>T: Command + authenticated identity
    T->>A: Validated input
    A->>A: Coordinate room and authorize
    A->>D: Apply valid intention
    D-->>A: Domain result
    A->>A: Capture immutable snapshot and revision
    A->>A: Release coordination
    A->>P: Publish permitted view
    P-->>C: Live update
    A-->>T: Command result
    T-->>C: Response
```

## Transport contracts and security

Keep these existing routes and messages during structural refactoring:

| Surface                     | Existing contract                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Room creation/join          | POST /api/games (optional `training`, `maxPlayers`, `wormInStartingDecks`, `trojanHorseInStartingDecks`), POST /api/games/join      |
| Room query/start/leave/kick | GET /api/games/{gameId}; POST suffixes /start, /leave, /kick                                                                        |
| Public rooms                | GET /api/games/public; POST /api/games/public/{gameId}/join                                                                         |
| Lobby configuration         | PUT suffixes /visibility, /max-players, /deck-options, /robot-name; POST suffixes /robot, /robot-name/suggestion, /map, /start-tile |
| Gameplay queries            | GET /api/game/{roomId}/hand and /state; additive /snapshot for reconnect recovery                                                   |
| Gameplay commands           | POST /api/game/{roomId}/registers and /choice (interactive card `choice`, or reboot `direction`)                                    |
| Activation finished         | POST /api/game/{roomId}/activation/{round}/finished once the client has shown the round's activation                                |
| Programming progress        | PUT /api/game/{roomId}/register-progress with `filledRegisters` (0 to 5) and optional `expectedRound`: only the number is sent     |
| Map catalog                 | GET /api/maps                                                                                                                       |
| SockJS/STOMP connection     | /api/ws-roborally                                                                                                                   |
| Ready command               | /app/game/{roomId}/player-ready                                                                                                     |
| Ready broadcast             | /topic/game/{roomId}/ready-status with playerId and isReady                                                                         |
| Public game state           | /topic/game/{roomId}/state-update with GameStateResponse, revision, readyPlayers and registerCounts (filled registers per player)  |
| Room broadcasts             | /topic/game/{roomId}/kicked and /robot-names                                                                                        |

The singular /api/game and plural /api/games are intentional existing contracts.
Do not normalize them during package moves.

Identity comes from JWT/Principal, never a payload playerId. Controllers delegate
use-case authorization to application services. Translate domain/application
failures at transport boundaries; do not introduce HTTP exceptions into the domain.

WebSocket CONNECT validates the JWT and records the authenticated connection.
StompInboundInterceptor permits SEND only to the existing player-ready application
route, and SUBSCRIBE only to explicit ready-status, robot-names, kicked and
state-update topics for a current room member. Wildcards, unknown destinations,
private-hand topics and client SEND to broker topics are denied. The WebSocket
endpoint uses the configured HTTP CORS origin allowlist.

StompRoomAccessRegistry checks token expiry and membership again immediately before
outbound handling. Leave/kick/close revoke subscriptions under the room coordinator;
rejoining does not reactivate old subscriptions. A kicked player can receive their
own one terminal kicked notification through an already authorized subscription.
Disconnect removes connection bookkeeping. Messages already handed to the socket
before revocation cannot be recalled; network I/O never runs under a room lock.
RoomAccessRevoker is the application port; the STOMP registry implements it without
network I/O. GameController returns 403 for kicked players, including snapshot reads.

Shared topics contain only the public game representation. Current hands and
unrevealed programmed registers are never included. Pending choices concern cards
already revealed during activation. Private hands remain authenticated REST responses;
there is no private-hand WebSocket destination in this step.

### Revisioned game state and reconnect recovery

Each started room's GameSession owns a monotonically increasing revision, beginning
at 1. Accepted game changes advance it under RoomCoordinator: dealing a new hand,
register submission, a choice, readiness and player removal. Repeated read-only
snapshots do not advance it. Revisions describe game state, not lobby configuration.
A room ID is not reused after closure; restart still loses all in-memory state.

GameStateResponse adds revision and readyPlayers to the existing fields. The
state-update topic publishes that same public representation, captured with its
revision before unlocking. readyPlayers maps player IDs to booleans; a missing ID
means not ready. Round completion clears readiness, and leaving removes that player.
The existing ready-status JSON and all existing destinations remain compatible.
Legacy readiness events are unrevisioned; new clients should use state-update.

GET /api/game/{roomId}/snapshot returns GameRecoveryResponse with state and hand.
Both are captured within one authorized room operation; hand belongs only to the
JWT subject, including their own locked registers when applicable. If necessary,
this query deals that player's hand through the same rules as /hand. It also works
while waiting for an interactive choice or after the match stops. Neither deals
the next round's hand before that player's client has reported the round's
activation finished; until then the hand is empty.

Register, choice and ready commands accept an optional expectedRound. A supplied
round must match the session before mutation, otherwise the command is rejected
without publishing or advancing the revision. Existing clients may omit it for
compatibility. The current frontend supplies expectedRound for these commands.
This is not general command deduplication or same-round optimistic concurrency.

Implemented frontend reconnect protocol:

1. Connect with a valid token; subscribe to state-update with a unique STOMP receipt
   header and buffer received state messages.
2. Wait for the matching RECEIPT. StompSubscriptionReceiptInterceptor emits it only
   after the simple broker has processed the authorized SUBSCRIBE. Merely sending
   SUBSCRIBE is insufficient to close the subscribe/snapshot race.
3. Fetch the authenticated /snapshot, install its state and private hand, then apply
   buffered state updates with strictly newer revisions. Ignore duplicates and older
   revisions. Refetch /snapshot on a revision gap to recover the private hand too.
4. Repeat after disconnect or token renewal. Treat 401/403/404 as loss of game access.

Spring preserves broker publication order per connection, but concurrent application
operations may publish in a different order after unlocking. Revisions, not arrival
order, decide which snapshot is current. WebSockets remain best-effort delivery;
the frontend recovers on reconnect, revision gaps, focus, online events and completed
commands. Failed snapshots retry, but healthy game state is no longer polled.
Commands remain disabled until subscription and private-state recovery complete.
Room membership and public-room listings retain their existing polling.

The transport wiring follows Spring's [token authentication guidance](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/authentication-token-based.html)
and [message ordering guidance](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/ordered-messages.html).

## Damage, rebooting and board lasers

Cards follow domainModel.md: `Card` permits `ProgrammingCard`, `SpecialProgrammingCard` and
`DamageCard`; `Spam`, `Worm` and `TrojanHorse` are the damage cards (there is no VIRUS). The supply of SPAM is
unlimited; a Worm or Trojan Horse only exists in a starting deck when the host turned that option on. Domain code (PlayerMat,
RoundResolution, MovementResolver, GameEngine) works on `Card`; `CardType` is the identifier that
travels over the API (`WORM` and `TROJAN_HORSE` joined `SPAM`; other JSON card names are unchanged).

- Damage: `PlayerMat.takeDamage` puts SPAM cards in the discard pile; they are shuffled into the draw
  pile with it and can be drawn, programmed in any register and are discarded unplayed like other cards.
- A SPAM card in an activating register is removed from the deck. The top card of the draw pile (the
  discard pile is reshuffled in if it is empty) is played in its place; replacement SPAM cards are removed
  the same way until a card that is not damage is played (a Trojan Horse drawn this way gives 2 SPAM, a Worm reboots
  the robot, see below). One chain, `PlayerMat.playReplacement`, serves SPAM, Trojan Horse and the Again rule below.
  `RobotActionSnapshot.replacement` and
  `RobotStepResponse.replacement` tell all players which card was played. A replacement that needs a choice
  (Weasel/Sandbox Routine) pauses the round like a programmed one, and AGAIN repeats what the replacement did.
  The replacement is discarded with the round's other played cards.
- Worm (optional): `CreateRoomRequest.wormInStartingDecks` (default false; the host can change it in the waiting room
  with `PUT /deck-options` / `RoomService.setDeckOptions`, host only, locked once the game starts; returned in
  `RoomResponse` and kept in the game snapshot) puts one `Worm` in each player's starting deck in addition to the
  default cards, in training rooms as well. It is a damage card like SPAM: it can be drawn, programmed in any register
  and is discarded unplayed at the end of the round. When its register activates (`MovementResolver.activateWorm`)
  it is removed from the deck for good (`PlayerMat.activateWorm`), nothing is played in its place, and the robot
  reboots at once from where it stands, exactly like a fall: 2 SPAM, the registers that have not activated are
  discarded, the robot goes to the reboot token of its board or its start space, and the player picks the facing when no
  token fixes it. A Worm that is drawn as the replacement for a SPAM does the same. In the replay the step has
  `card` WORM (or SPAM with `replacement` WORM), `rebooted` true and `damageTaken` 2; `fellX`/`fellY` are null
  because the robot did not fall.
- Trojan Horse (optional): `trojanHorseInStartingDecks` works like `wormInStartingDecks` (off by default, set at creation or
  with `PUT /deck-options`, in `RoomResponse` and the game snapshot) and the two options are independent. It is a damage card
  like SPAM: drawn, programmed in any register, discarded unplayed. When its register activates
  (`PlayerMat.activateTrojanHorse`): the player takes 2 SPAM into the discard pile, the Trojan Horse is removed from the
  deck, and the top card of the deck is played in the register. The SPAM goes to the discard pile first, so an empty
  deck is rebuilt from the discard pile including them. A damage card drawn as the replacement is handled the same way
  until a non-damage card is played: SPAM is removed, a further Trojan Horse gives 2 more SPAM, a Worm reboots.
  `RobotStepResponse` shows `card` TROJAN_HORSE, `replacement` the card played, and `damageTaken` with the SPAM
  (`RoundResolution.recordDamage`), so every player sees both. Special rule: an AGAIN in the register right after a
  Trojan Horse does not repeat anything but plays the top card of the deck (`RoundResolution.followsTrojanHorse`,
  `PlayerMat.playTopCard`; the Again stays in its register and is discarded normally). Its `replacement` is the card
  drawn; a later Again repeats that card as usual. Only a programmed Trojan Horse starts this rule, not one that was
  merely drawn as the replacement for another damage card.
- Falling: moving (by card, push, belt or push panel) off the map or onto a pit is not blocked; the robot stops
  and reboots. `GameMap.isBlocked` (walls, antenna) and `GameMap.isFallPosition` (off the map, pit) replace the old
  "the edge is a wall" rule; `canMove` keeps its meaning for tile-to-tile steps.
- Reboot: the player gets 2 SPAM cards in the discard pile and discards the registers that have not activated.
  The robot goes to a reboot token of the board it fell from (the nearest one if the board has several), or to its
  own start space if that board has no token. Tokens belong to the course, like checkpoints: `rebootTokens` in the
  map file (`boardId`, `x`, `y`, `direction`) on start boards and game boards alike. Board templates cannot carry
  tokens. Special rule "reboot token on the start board": a course with a token on its start board (at most one) sends
  every rebooting robot to it, whichever board it fell from. A robot that lands on any token faces the way its arrow
  points, so no facing is chosen and the round does not pause; the arrow also pushes an occupant. Only a robot that
  goes back to its start space (no token) lets its player pick the facing. (The other special rule, checkpoints on conveyor belts, is not implemented yet.) An occupant of the
  token is pushed one space in the arrow direction if that is possible (no wall, no pit, no map edge, and robots in the
  way can be pushed too); otherwise it goes to its own start space, or to another free start space. The robot
  takes no further turns this round (it can still be hit or pushed). When the facing is not fixed by the token the round pauses after the step in which the
  robot fell until its player picks the facing: `POST /api/game/{roomId}/choice` with `{"direction": "NORTH"}`
  (and optional `expectedRound`). `PendingChoiceResponse.kind` is `CARD` or `REBOOT_DIRECTION`; for the latter
  `directions` lists the options and `card` is null.
- Board lasers: `ActivationStep.BOARD_LASER` follows GEAR in every register. Each laser fires from its own tile
  in its direction; the beam stops at the first robot, a wall or the priority antenna. That robot's player takes
  one SPAM card per beam (`Laser.beams`: 2 for a double laser); robots behind it are not hit. Beams of different
  lasers that hit the same robot add up. Replay phases are kept when a robot took damage or rebooted.
- The rules reach the players' mats only through the `PlayerDecks` port (`SessionPlayerDecks` in the engine package),
  so the resolver stays independent of storage.
- Board data: `laser` (`{"direction": "EAST", "beams": 1}`) is an optional tile field in board templates; it sits on a
  tile whose back wall is in the template's `walls`. Reboot tokens come from the course (see above); the assembler puts
  them on the tiles (`Tile.rebootToken`), so the game state shows them like any other tile feature.
- Replay: a robot step carries `fellX`/`fellY`, the pit or off-board space it fell into (possibly outside the map), so a
  client can show the fall before the robot reappears on its token. A BOARD_LASER phase carries `beams`: every laser that
  fired with its end tile and the player it hit (null if nobody). Phases without damage are not kept, so beams that hit
  nobody are only reported alongside a hit.

## Ordered implementation checklist

| Step                      | Work                                         | Completion criteria                                                                                                                                                     |
| ------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1                         | Record existing contracts and baseline tests | Endpoints, payloads and rules have regression coverage                                                                                                                  |
| 2 — complete              | Move code into feature packages              | Imports, scanning and clean-build tests work; no behavior or wire changes                                                                                               |
| 3 — complete              | Remove domain transport dependencies         | Domain results replace RoundReplayResponse; mappers preserve JSON; domain has no transport imports                                                                      |
| 4 — complete              | Extract use cases, storage and publication   | Controllers delegate; engine is testable without Spring; room messaging uses ports                                                                                      |
| 5 — complete              | Introduce shared per-room coordination       | Start/leave/kick/submit and lazy-creation/close races tested; no publication under locks; publisher failures cannot interrupt cleanup; public metadata removed on close |
| 6 — complete (backend)    | Add authorized revisioned live updates       | Destination authorization, revocation/expiry, delayed revisions, private snapshots and receipt-confirmed reconnect tested                                               |
| 7 — complete (game state) | Consume revisioned game updates              | Receipt-confirmed recovery, stale-update rejection and private-hand restoration tested; game polling removed; room polling retained                                     |

The initial fixes, steps 2–7 and the naming standardization pass are delivered. The Spring layer package organization is also complete. Keep each later step independently reviewable and
preserve compatibility until an explicitly coordinated contract migration.

Additional follow-up criteria from the backend audit:

- Replace HTTP-specific service exceptions with application exceptions mapped at
  REST/STOMP boundaries, preserving public error contracts.
- Resolve the game/map definition dependency cycle through a focused domain
  extraction, keeping the domain compilable without Spring or transport libraries.
- Review identical internal/public response shapes individually; retain mappings
  where public serialization differs from domain snapshots.

## Validation

Run from the repository root:

```sh
mvn -q -f backend/pom.xml test
```

Current targeted regression coverage checks authenticated ready delegation,
ready/not-ready publication, no publication after rejection, publication outside
the room coordination lock, the unchanged STOMP payload/destination, readiness cleanup and
defensive register copying. Existing integration tests exercise the STOMP wire
contract. Step 3 also tests replay JSON equivalence, immutable replay capture,
legacy map aliases and the full application's board serialization configuration.
The domain, including GameEngine, can be compiled with only the Java standard
library. Step 4 adds direct engine tests for per-player hands, five-register
lock-in, activation and rejected submissions; repository tests cover concurrent
first access; lifecycle tests cover host/guest leave and rejected kicks.

Step 5 adds deterministic latch-based tests for start/leave, lazy session creation/close,
and submit/kick conflicts, simultaneous submissions resolving one round, independent
rooms, nested publication outside locks, publisher failures and public metadata cleanup.
Ready-first initialization and rejection after membership removal are also covered.

Step 6 tests allowed/denied destinations, wildcard and broker-SEND rejection,
revocation across rejoin (including fresh subscriptions on the same connection),
token expiry, terminal kick delivery, private-hand isolation,
stale-round rejection, delayed publication revisions, and snapshots during pending
choices. Real SockJS/STOMP tests verify subscription receipts, kick revocation and
reconnect snapshots. Step 7 adds client tests for subscription receipts, buffered
updates, duplicate/out-of-order rejection, gaps, reconnects, private-hand refresh,
terminal access errors, token renewal and stale asynchronous work. A local two-player
browser harness using the real frontend hooks and Spring backend verified recovery
of a locked program and pending choice after disconnect, recovery after a dropped
revision, and no snapshot requests while idle. Existing component tests cover the
GamePage integration. Preserve existing checkpoint, priority,
movement, training and interactive-card regression tests.

Review this document alongside code: update class mappings and clearly mark
completed migration steps rather than presenting target guarantees as current.
