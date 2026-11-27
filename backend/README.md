# Backend documentation

See [Backend Architecture and Refactoring Guide](ARCHITECTURE.md) for responsibilities, package structure and the migration checklist.

## US49 match history database setup

The game database account used by the backend needs data access, but not schema-creation rights. Before deploying US49, connect to the **same game database** named in `SPRING_DATASOURCE_GAME_URL` as its schema owner and run `src/main/resources/db/schema-history.sql` with `psql -v ON_ERROR_STOP=1 -f ...`. From the repository root, the script path is `backend/src/main/resources/db/schema-history.sql`. It creates `public.matches`, `public.match_players`, and their indexes. The backend does not run this script or Hibernate DDL for the game persistence unit at startup.

As the schema owner, grant the runtime role (`GAME_DB_USER`) access after running the script, replacing `game_runtime_role` with the actual PostgreSQL role:

```sql
GRANT USAGE ON SCHEMA public TO game_runtime_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.matches, public.match_players TO game_runtime_role;
GRANT USAGE, SELECT ON SEQUENCE public.match_players_id_seq TO game_runtime_role;
```

Verify with the runtime account that `SELECT COUNT(*) FROM public.matches` and `SELECT COUNT(*) FROM public.match_players` both succeed, then start the backend. A new match can be saved only after this one-time setup.

## Custom map database setup

Personal custom maps use the same game database and deliberately do not rely on Hibernate schema creation. Before deploying the custom-map feature, run `backend/src/main/resources/db/schema-custom-maps.sql` as the schema owner, then grant the runtime role access:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_maps TO game_runtime_role;
```

The table stores each validated layout under a server-generated ID and its authenticated owner. If this script has not been applied, the built-in catalog still loads, but personal map library requests cannot succeed.

## US57 finished public rooms

Apply `src/main/resources/db/schema-finished-public-rooms.sql` to the same game database before starting this version of the backend. If the runtime account differs from the schema owner, grant it `SELECT` and `INSERT` on `public.finished_public_rooms`. The public list shows the 15 most recent finishes from this table, including after the backend restarts.

# Backend map layout preview

`GET /api/maps/default` returns a static board layout compatible with the frontend's `MapLayoutData`. It requires the existing bearer-token authentication. It does not require a room, create a game session, or change any live game.

The response contains `id` (`extra-crispy`), `name` (`Extra Crispy`), and `boards`. Each board has:

| Field      | Meaning                                                                                                  |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| `id`       | Unique, nonempty board instance ID                                                                       |
| `kind`     | `start` (3 × 10 tiles) or `game` (10 × 10 tiles)                                                         |
| `x`, `y`   | Integer top-left position of the rotated block in map tile coordinates; negative positions are supported |
| `rotation` | Clockwise degrees: `0`, `90`, `180`, or `270`                                                            |
| `tiles`    | Special tiles, with coordinates and directions local to the unrotated board                              |

Tile fields reuse the existing `Tile` JSON contract. Unset optional properties are omitted; boolean flags are included. Missing tile positions inside a board represent ordinary floor. Spaces outside placed boards are not floor tiles.

The default is Extra Crispy, with an unrotated start board at `(0, 0)` and game board 4A at `(3, 0)`. The source is the user-supplied 4A image, oriented with its label upside down at the top-left. Coordinates below are 1-based and local to each board; code stores zero-based coordinates.

The permanent start template has spawn points at `(2,2)`, `(1,4)`, `(2,5)`, `(2,6)`, `(1,7)`, `(2,9)` in that order. Its walls are north at `(2,3)`, east at `(3,5)` and `(3,6)`, and south at `(2,8)`. Start A (`start-a`) also contains ordinary eastbound conveyors at `(3,1)` and `(3,10)`. Exact template contents and spawn order are covered by tests; the general layout validator allows other start templates.

Game-board checkpoints are 1 at `(8,3)`, 2 at `(3,8)`, 3 at `(8,8)`, and 4 at `(3,3)`. Pits occupy columns 4 and 7 in rows 3, 4, 7, and 8. The map includes 18 express conveyor tiles, 4 regular conveyor tiles, 2 gears, and the pictured walls. Only existing object types are included: lasers, energy stations, antenna, and reboot markers from the reference are omitted. No new object mechanics are introduced.

`DefaultMapLayoutService` implements `MapLayoutService`, loads the immutable resource catalog once on construction and validates every playable course. `MapLayoutValidator` can be reused by future game-session creation. It requires exactly one start board, at least one game board, no overlap, and one edge-connected map. Connections may share 1–10 tile edges. The start board may connect only through its exit: east at 0°, south at 90°, west at 180°, and north at 270°. Corner contact alone is not a connection. Template dimensions must match their kind. Resource coordinates must be JSON integers; no write endpoint is provided.

The default definition is now also used by training games. `POST /api/games` accepts optional `training: true`; new multiplayer rooms also use the selected catalog layout. Training rooms are solo-only. Their state includes an additive `layout` field alongside global robot coordinates and flattened tile data, so rendering and gameplay share one definition. The frontend displays that layout through `MapLayout` and places robots in global coordinates.

Training currently compiles only unrotated, nonnegative layouts that fill their rectangular bounds and contain a spawn. Unsupported definitions fail instead of silently creating playable floor outside the boards. The default is 13 × 10, spawning at zero-based `(1, 1)`, with checkpoint 1 at global `(10, 2)`.

Existing legacy room models without a map ID retain their 12 × 12 fallback. No existing endpoint is deprecated. Arbitrary rotated or offset layouts in live gameplay remain a later migration step.

Run backend tests from the repository root:

```sh
mvn -q -f backend/pom.xml test
```

## Lobby map and start selection

`GET /api/maps` returns the authenticated playable catalog. Register resource paths in `map-catalog.json`; its course list determines display order and `defaultMapId` selects the default. Catalog entries must have unique IDs and pass gameplay compilation, which currently supports unrotated, nonnegative, filled rectangular layouts.

Room responses include `mapId` and nullable `players[].startPosition` (zero-based global coordinates). The lobby fetches the catalog once and polls room state for reservations.

- `POST /api/games/{gameId}/map`, body `{"mapId":"extra-crispy"}`: host-only, waiting rooms only. A changed map clears all start reservations; reselecting the same map preserves them.
- `POST /api/games/{gameId}/start-tile`, body `{"mapId":"extra-crispy","position":{"x":1,"y":1}}`: reserve an available spawn. Use `"position":null` for automatic assignment. A stale map ID or occupied tile returns 409.
- All actions use the authenticated identity and require room membership. Reservations, joins and game start are synchronized. Rooms reject joins beyond the number of spawn tiles.
- At start, selected tiles are preserved, then remaining players receive free tiles in template order. Gameplay uses these positions and the selected layout. Setup is locked after start.

The frontend renders at most three memoized previews, with a shared selection for the room. Extra Crispy remains the default; Risky Crossing is also available in the catalog.

## Risky Crossing (5A)

`risky-crossing` uses the same start template and a game board at global `(3,0)`. In 1-based local coordinates, checkpoint 1 is at `(6,8)`, checkpoint 2 at `(9,1)`, and a clockwise gear at `(2,10)`. The supplied image defines a closed loop of 28 regular conveyor tiles and four corner paths totaling 16 express conveyor tiles. Game-board energy spaces are omitted because their mechanics are not implemented. There are no game-board pits or walls in this definition.

The host selects it through the existing map endpoint; the frontend catalog and carousel require no hardcoded map additions.

## Worm and Trojan Horse card options

`POST /api/games` accepts the optional booleans `wormInStartingDecks` and `trojanHorseInStartingDecks` (both default
`false`, independent of each other). When `true`, every player's starting deck holds one Worm card (`WORM`), or one
Trojan Horse card (`TROJAN_HORSE`), in addition to the default cards. Room responses and the saved game snapshot (older
snapshots read as `false`) include them.

The host can change them in the lobby with `PUT /api/games/{gameId}/deck-options`, body
`{"wormInStartingDecks":true,"trojanHorseInStartingDecks":false}`; an option left out keeps its value and a body with
neither is rejected with 400. Only the host may ask (403 otherwise), and only while the room is waiting (409 once the
game has started). It answers with the updated room and announces the change to the lobby like the other setup
changes. Decks are built when the game starts, so the choice at that moment is the one that counts.

The Worm is a damage card like SPAM: it can be drawn, programmed in any register, and is discarded unplayed at the end of
the round. When its register activates the robot reboots immediately (see "Board lasers and reboot tokens"): the Worm
leaves the deck, no card is played in its place, the player takes 2 SPAM cards, and the rest of the program is discarded.
In the round replay the step shows `card: "WORM"` with `rebooted: true`, `damageTaken: 2` and no `fellX`/`fellY`. A Worm
drawn as the replacement of an activating SPAM reboots the robot the same way (`card: "SPAM"`, `replacement: "WORM"`).

The Trojan Horse is a damage card too. When its register activates the player takes 2 SPAM cards (into the discard pile),
the Trojan Horse leaves the deck, and the top card of the deck is played in that register instead; if the deck is empty,
the discard pile, including the new SPAM, is shuffled into a new deck. A damage card drawn as the replacement is handled
the same way until a card that is not damage is played (SPAM is removed, another Trojan Horse gives 2 more SPAM, a Worm
reboots the robot). The replay shows `card: "TROJAN_HORSE"`, the card played as `replacement`, and `damageTaken` with the
SPAM. An `AGAIN` in the next register does not repeat the Trojan Horse: it plays the top card of the deck instead
(`card: "AGAIN"`, `replacement` is that card).

## Resource definitions

All paths below are relative to `src/main/resources`. Resources are read as classpath streams, including inside a packaged JAR.

- `map-catalog.json`: `defaultMapId`, ordered `startTemplates`, `boardTemplates`, and `maps` resource paths.
- `starttemplates/start-a.json`: reusable Start A terrain; tile array order determines automatic spawn assignment.
- `boardtemplates/4a.json` and `5a.json`: reusable terrain, without checkpoints.
- `maps/*.json`: map ID/name, board placements, and checkpoint overlays.

A template has `templateId`, `name`, `kind`, `width`, `height`, and `tiles`. Tiles use the existing API fields; omitted boolean properties default to false. Coordinates must be present, unique and in bounds. Checkpoints belong exclusively to maps.

For example, add `maps/new-race.json` to reuse 4A with a different checkpoint:

```json
{
  "mapId": "new-race",
  "name": "New Race",
  "boards": [
    { "boardId": "start", "templateId": "start-a", "x": 0, "y": 0, "rotation": 0 },
    { "boardId": "game", "templateId": "4a", "x": 3, "y": 0, "rotation": 0 }
  ],
  "checkpoints": [{ "boardId": "game", "x": 7, "y": 2, "number": 1 }]
}
```

Append its path to `maps` in `map-catalog.json`. To introduce terrain, create a new template and register its path in the appropriate template list. No Java or frontend change is needed. Restart the backend to load changes.

All resource coordinates are **zero-based**. Checkpoint coordinates and tile directions are local to the unrotated template; placement coordinates identify the rotated board's top-left corner. Checkpoint numbers must be unique and consecutive from 1, and cannot occupy pits. Overlays preserve the tile's other properties and never mutate shared templates.

`ClasspathMapCatalogRepository` handles reading/deserialization; `MapDefinitionValidator` checks definitions and references; `MapLayoutAssembler` adds map checkpoints; `MapLayoutValidator` checks geometry. Invalid definitions abort initialization with their resource path. The catalog additionally enforces the existing gameplay restriction to unrotated, nonnegative, filled rectangles. Rotation metadata remains local for the frontend renderer; this change does not add rotated gameplay.

Frontend renderer tests use small synthetic fixtures under `src/tests/fixtures`; they are not production map definitions. Production previews always use the backend catalog.

## Burnout (2B)

`burnout` reuses Start A and places template `2b` at global `(3,0)`, unrotated, in the supplied image's orientation. In **1-based game-board coordinates**, checkpoints 1–3 are at `(9,6)`, `(1,1)`, and `(10,10)`.

2B contains four pits, a clockwise gear, eight wall edges, four regular conveyors and sixteen express conveyors, including the twelve-tile clockwise central loop. Laser emitters are not in the template data yet (see "Board lasers and reboot tokens" for how to add them) and energy spaces are omitted because their gameplay mechanics are not implemented. The reference image's different start strip is replaced by the shared Start A template.

## Start selection

Every room uses the course catalog, including training. Room responses include `startBoardConfig` with reservation owners.

Start selection requires the map the player is looking at: `{ "mapId": "extra-crispy", "position": { "x": 1, "y": 1 } }`. A request without the current `mapId` is rejected with 409, so an old selection cannot bypass map-change checks.

Chop Shop Challenge (`chop-shop-challenge`) combines Start A, 2A and 3A in the
pictured orientation at `(0, 0)`, `(3, 0)` and `(13, 0)`. Its gameplay grid is
23 × 10 with six checkpoints. Start A follows the reference artwork rather than
its conflicting “Start B” caption. Board templates include push-panel directions,
active registers and backing walls. Lasers are not in the template data yet (see "Board lasers and reboot tokens"), reboot
tokens are set per course, and energy spaces are omitted because their gameplay mechanics are not implemented. Pits retain the
existing pit representation and behavior; this course adds no new rules.

## Board lasers and reboot tokens

### A laser: on a board template tile

A laser belongs to the board, so it goes on a tile in the board template (`resources/boardtemplates/<id>.json`).
It fires from the middle of its own tile in `direction`; `beams` is 1 for a single laser, 2 for a double and 3 for a
triple, and it is also how many SPAM cards a hit deals. The laser is bolted to a wall, so put the wall on the side
**behind** the laser (the opposite of `direction`), as for push panels:

```json
{
  "x": 4,
  "y": 0,
  "walls": { "north": true },
  "laser": { "direction": "SOUTH", "beams": 1 }
}
```

This laser sits in column 4 of the top row, is mounted on the north edge and fires south down the column. A double
laser firing west from the right edge of the board, in row 6:

```json
{
  "x": 9,
  "y": 6,
  "walls": { "east": true },
  "laser": { "direction": "WEST", "beams": 2 }
}
```

A laser can share a tile with a conveyor or a gear, but not with a pit or the antenna. The beam stops at the first
robot (a robot on the laser's own tile is hit), a wall, the priority antenna or the edge of the map, and every
register fires it in the board laser step. Directions are `NORTH`, `EAST`, `SOUTH` or `WEST` in the template's own
orientation; a rotated board turns its lasers with it. The frontend draws the emitter (2D and 3D) and the beam in
the replay without any further setup.

### A reboot token: in the map, not the board

Reboot tokens belong to the map, like checkpoints, because the same board can have a token in one map and
none in another. Put them in the map file (`resources/maps/<mapId>.json`) next to `checkpoints`. `x` and `y`
are tile coordinates on the board `boardId` (not on the whole map):

```json
"rebootTokens": [
  { "boardId": "start", "x": 0, "y": 0, "direction": "EAST" },
  { "boardId": "game-1", "x": 2, "y": 2, "direction": "NORTH" }
]
```

A course can have any number of tokens. A robot that falls reboots on the nearest token of the board it fell from and faces the way the token's arrow points,
so its player does not choose a facing; the arrow also pushes a robot that is already on the token one space. If the
board has no token the robot goes back to its own start space and its player picks the facing. Special rule: a token on
the start board (at most one) is the course's token for every robot, whichever board it fell from. A token cannot share
a tile with a pit, the antenna or a checkpoint, and board templates cannot carry one.
