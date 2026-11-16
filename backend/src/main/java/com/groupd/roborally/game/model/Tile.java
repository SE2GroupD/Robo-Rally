package com.groupd.roborally.game.model;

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
        String occupyingPlayerId,
        Laser laser,
        RebootToken rebootToken
) {

    public Tile(int x, int y, boolean hasPit, Walls walls, boolean hasAntenna, boolean isSpawnPoint,
                GearRotation gear, Conveyor conveyor, Integer checkpointNumber, PushPanel pushPanel) {
        this(x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpointNumber, pushPanel, null, null, null);
    }

    public Tile(int x, int y, boolean hasPit, Walls walls, boolean hasAntenna, boolean isSpawnPoint,
                GearRotation gear, Conveyor conveyor, Integer checkpointNumber, PushPanel pushPanel,
                String occupyingPlayerId) {
        this(x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpointNumber, pushPanel,
                occupyingPlayerId, null, null);
    }

    public static Tile createBlank(int x, int y) {
        return new Tile(x, y, false, null, false, false, null, null, null, null);
    }

    public static Tile createPit(int x, int y) {
        return new Tile(x, y, true, null, false, false, null, null, null, null);
    }

    public static Tile createWithWalls(int x, int y, Walls walls) {
        return new Tile(x, y, false, walls, false, false, null, null, null, null);
    }

    public static Tile createAntenna(int x, int y) {
        return new Tile(x, y, false, null, true, false, null, null, null, null);
    }

    public static Tile createSpawnPoint(int x, int y) {
        return new Tile(x, y, false, null, false, true, null, null, null, null);
    }

    public static Tile createGearTile(int x, int y, GearRotation rotation) {
        return new Tile(x, y, false, null, false, false, rotation, null, null, null);
    }

    public static Tile createConveyorTile(int x, int y, Conveyor conveyor) {
        return new Tile(x, y, false, null, false, false, null, conveyor, null, null);
    }

    public static Tile createCheckpoint(int x, int y, int number) {
        return new Tile(x, y, false, null, false, false, null, null, number, null);
    }

    public static Tile createPushPanelTile(int x, int y, PushPanel pushPanel) {
        return new Tile(x, y, false, null, false, false, null, null, null, pushPanel);
    }

    /** A laser mounted on a wall: {@code walls} should have the wall behind the laser. */
    public static Tile createLaserTile(int x, int y, Walls walls, Laser laser) {
        return new Tile(x, y, false, walls, false, false, null, null, null, null, null, laser, null);
    }

    public static Tile createRebootToken(int x, int y, RebootToken rebootToken) {
        return new Tile(x, y, false, null, false, false, null, null, null, null, null, null, rebootToken);
    }

    public Tile copyWithOccupant(String newPlayerId) {
        return new Tile(this.x, this.y, this.hasPit, this.walls, this.hasAntenna,
                        this.isSpawnPoint, this.gear, this.conveyor,
                        this.checkpointNumber, this.pushPanel, newPlayerId, this.laser, this.rebootToken);
    }

    public Tile copyWithCheckpoint(int number) {
        return new Tile(x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, number, pushPanel,
                occupyingPlayerId, laser, rebootToken);
    }

    public Tile copyWithRebootToken(RebootToken token) {
        return new Tile(x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpointNumber, pushPanel,
                occupyingPlayerId, laser, token);
    }

    /** The same tile at map coordinates {@code (newX, newY)}. */
    public Tile copyAt(int newX, int newY) {
        return new Tile(newX, newY, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpointNumber, pushPanel,
                occupyingPlayerId, laser, rebootToken);
    }
}
