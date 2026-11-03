package com.groupd.roborally.game.domain;

public record Tile(
        int x,
        int y,
        boolean hasPit,
        Walls walls,
        boolean hasAntenna,
        boolean isSpawnPoint,
        GearRotation gear,
        Conveyor conveyor,
        Integer checkpointNumber,
        PushPanel pushPanel,
        String occupyingPlayerId
) {

    public Tile(int x, int y, boolean hasPit, Walls walls, boolean hasAntenna, boolean isSpawnPoint,
                GearRotation gear, Conveyor conveyor, Integer checkpointNumber, PushPanel pushPanel) {
        this(x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpointNumber, pushPanel, null);
    }

    public static Tile createBlank(int x, int y) {
        return new Tile(x, y, false, null, false, false, null, null, null, null, null);
    }

    public static Tile createPit(int x, int y) {
        return new Tile(x, y, true, null, false, false, null, null, null, null, null);
    }

    public static Tile createWithWalls(int x, int y, Walls walls) {
        return new Tile(x, y, false, walls, false, false, null, null, null, null, null);
    }

    public static Tile createAntenna(int x, int y) {
        return new Tile(x, y, false, null, true, false, null, null, null, null, null);
    }

    public static Tile createSpawnPoint(int x, int y) {
        return new Tile(x, y, false, null, false, true, null, null, null, null, null);
    }

    public static Tile createGearTile(int x, int y, GearRotation rotation) {
        return new Tile(x, y, false, null, false, false, rotation, null, null, null, null);
    }

    public static Tile createConveyorTile(int x, int y, Conveyor conveyor) {
        return new Tile(x, y, false, null, false, false, null, conveyor, null, null, null);
    }

    public static Tile createCheckpoint(int x, int y, int number) {
        return new Tile(x, y, false, null, false, false, null, null, number, null, null);
    }

    public static Tile createPushPanelTile(int x, int y, PushPanel pushPanel) {
        return new Tile(x, y, false, null, false, false, null, null, null, pushPanel, null);
    }

    public Tile copyWithOccupant(String newPlayerId) {
        return new Tile(this.x, this.y, this.hasPit, this.walls, this.hasAntenna, 
                        this.isSpawnPoint, this.gear, this.conveyor, 
                        this.checkpointNumber, this.pushPanel, newPlayerId);
    }
}