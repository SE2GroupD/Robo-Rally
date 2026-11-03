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
behavior are unchanged. Spring still scans from com.example.demo. The health
controller lives in api, security configuration in security, and runtime wiring
in config. Empty repository/entity scan packages in the existing database
configuration remain unchanged; no persistent entities were introduced.

| Area | Current implementation |
| --- | --- |
| REST transport | RoomController, GameController, MapLayoutController, HealthController |
| Room lifecycle | RoomServiceImpl; PublicRoomServiceImpl handles public discovery/join |
| Game coordination | GameServiceImpl owns an in-memory session map, creates sessions lazily and coordinates rounds |
| Rules and state | GameSession, GameBoard, RoundResolution, MovementResolver, PriorityResolver, ProgrammingDeck and Robot |
| Maps | MapLayoutService plus MapResourceLoader, MapDefinitionValidator, MapLayoutAssembler and MapLayoutValidator |
| WebSocket transport | WebSocketConfig and GameWebSocketController |
| Ready notifications | GameEventPublisher port implemented by StompGameEventPublisher |
| Other notifications | RoomServiceImpl still sends kick and robot-name messages directly |

GameServiceImpl synchronizes game operations on sessions. RoomServiceImpl uses
synchronized methods. These are separate synchronization boundaries, not yet
one atomic boundary for room and game changes.

GameSession stores immutable RoundReplay domain values. ReplayMapper creates
the existing TurnResolutionDto at the API boundary. Domain packages no longer
import Spring, Jackson or API classes. Application services still contain some
mapping and transport-specific errors; these remain step 4 coupling points.
The frontend still uses REST reads/polling; full state streaming is a future step.

### Changes delivered so far

- Ready commands delegate from the controller to GameServiceImpl, which updates
  the session and then invokes GameEventPublisher outside the session lock.
- The STOMP adapter preserves the ready-status topic and PlayerReadyEvent payload.
- Removing a player also clears readiness.
- Submitted register lists are defensively copied.
- Step 3 replaces replay DTOs in domain state with immutable replay values.
- Room domain exceptions are plain Java exceptions; RoomController retains the
  existing status codes and error bodies.
- BoardJson and BoardJsonConfig own Jackson compatibility outside the domain,
  including legacy aliases, lowercase board kinds and omitted null tile fields.
  MapResourceLoader uses the same boundary with strict resource properties.
- CatalogDefinitions is a domain value rather than a nested loader result, so
  map validation no longer depends on the infrastructure loader.

Publication is currently best effort, not atomic with the state update. Failure
does not roll back accepted state. Concurrent notifications may arrive out of
order; revision-based reconciliation below is a target, not a delivered feature.

## Target responsibilities and dependency rules

SRP means one reason to change, not one method per class. Extract behavior when
its rules or dependencies change independently.

| Role | Owns | Must not own |
| --- | --- | --- |
| REST/WebSocket controller | Input binding, authenticated identity, transport validation and error translation | Game rules, state storage or broadcast orchestration |
| GameApplicationService | Use-case authorization, coordination, engine invocation, snapshot creation and publication | Movement or card rules |
| GameRoomManager | Membership, host, lobby configuration and room lifecycle | Round resolution or messaging |
| GameEngine | Rule execution through focused rule components and domain results | Spring, HTTP, STOMP, repositories or DTOs |
| GameSession | Live game state and its invariants | Transport representations |
| Repository adapters | Lookup, insertion and removal of rooms/sessions | Gameplay or authorization |
| Event publisher adapter | Destination selection and message serialization | Deciding whether a command is legal |
| DTO mappers | Public and player-specific representations | State mutation |
| Map catalog | Resource loading, validation and immutable course definitions | Live session mutation |

GameEngine is a target orchestration role, not a replacement giant class.
Reuse MovementResolver, PriorityResolver and other focused rule components.
Do not add unsupported mechanics such as lasers as part of structural work.

Use constructor injection for Spring-managed collaborators. Define interfaces
at meaningful boundaries such as storage and event publication; do not create
an interface for every implementation. Construct ordinary domain objects with
new when appropriate.

The domain must be plain Java with no Spring, HTTP, STOMP, persistence or
transport-DTO imports. Application services depend on domain types and ports.
Infrastructure implements these ports; configuration wires implementations.

~~~mermaid
flowchart LR
    Client --> API["REST / STOMP controllers"]
    API --> App["Application services"]
    App --> Domain["Pure Java domain"]
    App --> Ports["Repository / publisher ports"]
    Infra["In-memory / STOMP adapters"] -. implements .-> Ports
    Config["Spring configuration"] -. wires .-> App
    Config -. wires .-> Infra
~~~

## Package structure and remaining responsibilities

Keep the root package com.example.demo during migration to avoid an unrelated
rename. Create only packages with actual responsibilities.

~~~text
com.example.demo
├── room
│   ├── api                 # Room endpoints and transport DTOs
│   ├── application         # GameRoomManager, discovery, repository port
│   ├── domain              # Room, membership, lobby invariants
│   └── infrastructure      # In-memory room storage
├── game
│   ├── api                 # REST/STOMP endpoints, DTOs and mappers
│   ├── application         # Use cases, coordinator, storage/publisher ports
│   ├── domain              # GameEngine, session, rules, domain results
│   └── infrastructure      # In-memory sessions and STOMP publisher
├── maps
│   ├── api                 # Catalog endpoints and representations
│   ├── application         # Catalog queries
│   ├── domain              # Definitions, geometry and validation rules
│   └── infrastructure      # Classpath resource loading
├── security                # JWT and transport authorization
└── config                  # Application wiring and runtime configuration
~~~

| Existing code | Current placement / remaining treatment |
| --- | --- |
| RoomController and room DTOs | room.api |
| RoomServiceImpl | room.application; later split lifecycle into GameRoomManager, storage into repository, publication into adapter |
| PublicRoomServiceImpl | room.application; access rooms through the room boundary |
| GameController, GameWebSocketController and game DTOs | game.api |
| GameServiceImpl | game.application; later split use-case orchestration, domain resolution and mapping |
| GameSession, RoundResolution, resolvers, Robot, ProgrammingDeck | game.domain; replay DTO dependencies removed in step 3 |
| GameRoom, RoomPlayer and room enums | room.domain |
| GameBoard and gameplay model types | game.domain |
| GameEventPublisher / StompGameEventPublisher | game.application / game.infrastructure |
| MapLayoutService and maps classes | maps.application, maps.domain and maps.infrastructure respectively |
| WebSocketConfig and security configuration | config / security according to wiring versus authorization |

The tree describes intended responsibilities: package moves do not yet create
GameEngine, GameRoomManager or repository adapters. Those extractions remain
step 4. Domain-to-API DTO references were removed in step 3. GameBoard currently
uses map definitions and MapLayoutValidator, while map definitions reuse game
values; this pre-existing dependency cycle must be resolved in the later domain
extraction, not hidden by the new package names.

Preserve one canonical definition of shared value types. Map definitions may
reuse game-domain board values; game-domain logic must not depend on resource
loaders or catalog services. Avoid a generic shared/util package.

## State ownership and lifecycle

The room owns membership, host, map selection and spawn reservations. The session
owns robots, decks, programs, round progress, pending choices and outcome.
The application boundary coordinates changes that affect both.

Target one shared per-room coordinator for start, game commands, leave and kick.
Revalidate membership inside that boundary. Use a thread-safe room index for
discovery and avoid nested room/session locks. Independent rooms must not block
each other's rule execution.

Validate commands before mutation, update state and construct immutable results
under coordination, then release it before network publication. Do not expose
mutable live entities to transport code.

Lifecycle:
1. Create/join a waiting room and configure map, robots and start positions.
2. Start after validating host permissions, player count and spawn availability.
3. Deal cards server-side and accept valid player programs.
4. Resolve registers when all required programs have been submitted.
5. Pause for interactive choices and resume after valid responses.
6. Complete the round and return to programming, or finish with an outcome.
7. Explicit leave/kick updates room and session together; closing removes both.

A network disconnect is not an explicit leave. Reconnect retrieves authoritative
state. Preserve existing solo-training and multiplayer rules.

~~~mermaid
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
~~~

## Transport contracts and security

Keep these existing routes and messages during structural refactoring:

| Surface | Existing contract |
| --- | --- |
| Room creation/join | POST /api/games, POST /api/games/join |
| Room query/start/leave/kick | GET /api/games/{gameId}; POST suffixes /start, /leave, /kick |
| Public rooms | GET /api/games/public; POST /api/games/public/{gameId}/join |
| Lobby configuration | PUT suffixes /visibility, /max-players, /robot-name; POST suffixes /robot, /robot-name/suggestion, /map, /start-tile |
| Gameplay queries | GET /api/game/{roomId}/hand and /state |
| Gameplay commands | POST /api/game/{roomId}/registers and /choice |
| Map catalog | GET /api/maps |
| SockJS/STOMP connection | /api/ws-roborally |
| Ready command | /app/game/{gameId}/player-ready |
| Ready broadcast | /topic/game/{gameId}/ready-status with playerId and isReady |
| Room broadcasts | /topic/room/{gameId}/kicked and /robot-names |

The singular /api/game and plural /api/games are intentional existing contracts.
Do not normalize them during package moves.

Identity comes from JWT/Principal, never a payload playerId. Controllers delegate
use-case authorization to application services. Translate domain/application
failures at transport boundaries; do not introduce HTTP exceptions into the domain.

Current WebSocket configuration authenticates CONNECT. Membership-based
SUBSCRIBE authorization is additional future work: validate destination access,
reject unauthorized SEND/SUBSCRIBE destinations, and revoke access after
leave/kick. Authentication alone does not authorize a room subscription.

Shared topics contain only information every authorized room member may see.
Hands and private choices require authenticated player-specific responses or
destinations. Do not broadcast a complete private snapshot.

### Future live-state and reconnect migration

Retain REST commands and snapshots. Extend responses and live updates additively
with a monotonically increasing revision per room. Capture the revision with
the state under the same coordinator. A client ignores older revisions and
refetches on a detected gap.

On reconnect, subscribe and buffer updates, fetch the authorized REST snapshot,
then apply only newer updates. This closes the subscribe/snapshot race.
WebSockets are best-effort delivery, not a persistent event log. Keep polling
until frontend recovery and private-data handling are verified.

## Ordered implementation checklist

| Step | Work | Completion criteria |
| --- | --- | --- |
| 1 | Record existing contracts and baseline tests | Endpoints, payloads and rules have regression coverage |
| 2 — complete | Move code into feature packages | Imports, scanning and clean-build tests work; no behavior or wire changes |
| 3 — complete | Remove domain transport dependencies | Domain results replace TurnResolutionDto; mappers preserve JSON; domain has no transport imports |
| 4 | Extract use cases, storage and publication | Controllers delegate; engine is testable without Spring; room messaging uses ports |
| 5 | Introduce shared per-room coordination | Start/leave/kick/submit races tested; no network calls under locks |
| 6 | Add authorized revisioned live updates | Subscription denial/revocation, ordering, private data and snapshot recovery verified |
| 7 | Migrate frontend away from polling | Reconnect and gap recovery pass end to end before polling removal |

The initial targeted fixes, step 2 package migration and step 3 domain transport
decoupling are delivered. Steps 4–7 remain future work. Keep each later step independently reviewable and
preserve compatibility until an explicitly coordinated contract migration.

## Validation

Run from the repository root:

~~~sh
mvn -q -f backend/pom.xml test
~~~

Current targeted regression coverage checks authenticated ready delegation,
ready/not-ready publication, no publication after rejection, publication outside
the session lock, the unchanged STOMP payload/destination, readiness cleanup and
defensive register copying. Existing integration tests exercise the STOMP wire
contract. Step 3 also tests replay JSON equivalence, immutable replay capture,
legacy map aliases and the full application's board serialization configuration.
The domain can be compiled with only the Java standard library.

For subsequent steps, cover pure engine behavior without Spring, simultaneous
register submissions, start/leave/kick conflicts, unauthorized subscriptions and
commands, private-data isolation, duplicate/out-of-order updates and reconnect
during a round or pending choice. Preserve existing checkpoint, priority,
movement, training and interactive-card regression tests.

Review this document alongside code: update class mappings and clearly mark
completed migration steps rather than presenting target guarantees as current.
