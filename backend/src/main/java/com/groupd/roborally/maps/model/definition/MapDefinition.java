package com.groupd.roborally.maps.model.definition;

import java.util.List;

public record MapDefinition(String mapId, String name, List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints,
                            List<RebootTokenPlacement> rebootTokens) {

    public MapDefinition(String mapId, String name, List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints) {
        this(mapId, name, boards, checkpoints, List.of());
    }

    public MapDefinition {
        boards = List.copyOf(boards);
        checkpoints = List.copyOf(checkpoints);
        rebootTokens = rebootTokens == null ? List.of() : List.copyOf(rebootTokens); // optional in map files
    }
}
