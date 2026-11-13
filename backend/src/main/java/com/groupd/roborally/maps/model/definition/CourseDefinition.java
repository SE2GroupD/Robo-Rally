package com.groupd.roborally.maps.model.definition;

import java.util.List;

public record CourseDefinition(String id, String name, List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints,
                               List<RebootTokenPlacement> rebootTokens) {

    public CourseDefinition(String id, String name, List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints) {
        this(id, name, boards, checkpoints, List.of());
    }

    public CourseDefinition {
        boards = List.copyOf(boards);
        checkpoints = List.copyOf(checkpoints);
        rebootTokens = rebootTokens == null ? List.of() : List.copyOf(rebootTokens); // optional in the course files
    }
}
