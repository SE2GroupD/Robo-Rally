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

    /** The damage card in {@code registerNumber} activates: it is removed, and the top card of the deck replaces it. */
    PlayerMat.DamageReplacement activateDamageCard(Robot robot, int registerNumber);

    /** Gives the robot's player {@code count} SPAM cards in their discard pile. */
    void takeDamage(Robot robot, int count);

    /** Discards the robot's cards in registers {@code firstRegister}..5 that have not activated. */
    void discardRegistersFrom(Robot robot, int firstRegister);
}
