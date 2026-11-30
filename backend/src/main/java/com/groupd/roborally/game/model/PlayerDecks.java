package com.groupd.roborally.game.model;

/**
 * What the activation rules need from a player's mat when a robot is damaged, rebooted or
 * plays a damage card. Implemented over the game session, so the resolver stays free of storage.
 */
public interface PlayerDecks {

    /** Damage cards have no effect: used where no mats exist (rule tests on bare boards). */
    PlayerDecks NONE = new PlayerDecks() {
        @Override
        public PlayerMat.DamageReplacement activateDamageCard(Robot robot, int registerNumber) {
            return new PlayerMat.DamageReplacement(null, 1);
        }

        @Override
        public void takeDamage(Robot robot, int count) {
            // nothing to put the cards on
        }

        @Override
        public void discardRegistersFrom(Robot robot, int firstRegister) {
            // nothing to discard
        }
    };

    /** The SPAM in {@code registerNumber} activates: it is removed, and the top card of the deck replaces it. */
    PlayerMat.DamageReplacement activateDamageCard(Robot robot, int registerNumber);

    /** The Trojan Horse in {@code registerNumber} activates: 2 SPAM, it is removed, and the top card of the deck replaces it. */
    default PlayerMat.DamageReplacement activateTrojanHorse(Robot robot, int registerNumber) {
        return new PlayerMat.DamageReplacement(null, 1);
    }

    /** An Again that follows a Trojan Horse plays the top card of the deck instead of repeating it. */
    default PlayerMat.DamageReplacement playTopCard(Robot robot) {
        return new PlayerMat.DamageReplacement(null, 0);
    }

    /** The Worm in {@code registerNumber} activates: it is removed from the deck and nothing replaces it. */
    default void activateWorm(Robot robot, int registerNumber) {
        // nothing to remove it from
    }

    /** Gives the robot's player {@code count} SPAM cards in their discard pile. */
    void takeDamage(Robot robot, int count);

    /** Discards the robot's cards in registers {@code firstRegister}..5 that have not activated. */
    void discardRegistersFrom(Robot robot, int firstRegister);
}
