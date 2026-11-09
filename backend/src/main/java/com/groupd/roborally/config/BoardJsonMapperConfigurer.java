package com.groupd.roborally.config;

import com.fasterxml.jackson.annotation.*;
import com.groupd.roborally.game.model.Walls;
import com.groupd.roborally.game.model.GearRotation;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.Laser;
import com.groupd.roborally.game.model.RebootToken;
import com.groupd.roborally.game.model.PushPanel;
import com.groupd.roborally.maps.model.BoardKind;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.module.SimpleModule;

/** Serialization boundary shared by HTTP output and strict classpath map input. */
public final class BoardJsonMapperConfigurer {
    private BoardJsonMapperConfigurer() {}

    public static JsonMapper.Builder configure(JsonMapper.Builder builder, boolean strictResources) {
        var module = new SimpleModule("roborally-board-json");
        module.addDeserializer(GearRotation.class, new ValueDeserializer<GearRotation>() {
            @Override
            public GearRotation deserialize(JsonParser parser, DeserializationContext context) {
                GearValue value = context.readValue(parser, GearValue.class);
                return value == null ? null : GearRotation.valueOf(value.name());
            }
        });
        return builder.addModule(module)
                .addMixIn(Tile.class, strictResources ? TileStrictJson.class : TileJson.class)
                .addMixIn(Walls.class, strictResources ? WallsStrictJson.class : WallsJson.class)
                .addMixIn(Conveyor.class, strictResources ? ConveyorStrictJson.class : ConveyorJson.class)
                .addMixIn(BoardKind.class, BoardKindJson.class);
    }

    private enum GearValue {
        CLOCKWISE,
        @JsonAlias({"COUNTERCLOCKWISE", "COUNTER_CLOCKWISE"})
        COUNTERCLOCKWISE
    }

    private abstract static class BoardKindJson {
        @JsonValue
        public abstract String getValue();
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TileJson(
            @JsonProperty("x") int x,
            @JsonProperty("y") int y,
            @JsonProperty("hasPit") @JsonAlias({"hasPit", "pit", "isPit"}) boolean hasPit,
            @JsonProperty("walls") @JsonAlias({"walls", "wall", "isWall"}) Walls walls,
            @JsonProperty("hasAntenna") @JsonAlias({"hasAntenna", "antenna", "isAntenna"}) boolean hasAntenna,
            @JsonProperty("isSpawnPoint") @JsonAlias({"isSpawnPoint", "spawnPoint", "isSpawn", "spawn"}) boolean isSpawnPoint,
            @JsonProperty("gear") @JsonAlias({"gear", "gearRotation"}) GearRotation gear,
            @JsonProperty("conveyor") @JsonAlias({"conveyor", "conveyorTile"}) Conveyor conveyor,
            @JsonProperty("checkpointNumber") @JsonAlias({"checkpointNumber", "checkpoint", "isCheckpoint"}) Integer checkpointNumber,
            @JsonProperty("pushPanel") PushPanel pushPanel,
            @JsonProperty("occupyingPlayerId") @JsonAlias({"occupyingPlayerId", "occupant"}) String occupyingPlayerId,
            @JsonProperty("laser") Laser laser,
            @JsonProperty("rebootToken") RebootToken rebootToken
    ) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonIgnoreProperties(ignoreUnknown = false)
    private record TileStrictJson(
            @JsonProperty("x") int x,
            @JsonProperty("y") int y,
            @JsonProperty("hasPit") @JsonAlias({"hasPit", "pit", "isPit"}) boolean hasPit,
            @JsonProperty("walls") @JsonAlias({"walls", "wall", "isWall"}) Walls walls,
            @JsonProperty("hasAntenna") @JsonAlias({"hasAntenna", "antenna", "isAntenna"}) boolean hasAntenna,
            @JsonProperty("isSpawnPoint") @JsonAlias({"isSpawnPoint", "spawnPoint", "isSpawn", "spawn"}) boolean isSpawnPoint,
            @JsonProperty("gear") @JsonAlias({"gear", "gearRotation"}) GearRotation gear,
            @JsonProperty("conveyor") @JsonAlias({"conveyor", "conveyorTile"}) Conveyor conveyor,
            @JsonProperty("checkpointNumber") @JsonAlias({"checkpointNumber", "checkpoint", "isCheckpoint"}) Integer checkpointNumber,
            @JsonProperty("pushPanel") PushPanel pushPanel,
            @JsonProperty("occupyingPlayerId") @JsonAlias({"occupyingPlayerId", "occupant"}) String occupyingPlayerId,
            @JsonProperty("laser") Laser laser,
            @JsonProperty("rebootToken") RebootToken rebootToken
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record WallsJson(
            @JsonProperty("north") boolean north,
            @JsonProperty("east") boolean east,
            @JsonProperty("south") boolean south,
            @JsonProperty("west") boolean west
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = false)
    private record WallsStrictJson(
            @JsonProperty("north") boolean north,
            @JsonProperty("east") boolean east,
            @JsonProperty("south") boolean south,
            @JsonProperty("west") boolean west
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ConveyorJson(
            @JsonProperty("direction") Direction direction,
            @JsonProperty("isExpress") @JsonAlias({"isExpress", "express"}) boolean isExpress
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = false)
    private record ConveyorStrictJson(
            @JsonProperty("direction") Direction direction,
            @JsonProperty("isExpress") @JsonAlias({"isExpress", "express"}) boolean isExpress
    ) {}
}
