package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerDecks;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Robot;

/** Gives the activation rules access to the mats of the players in one session. */
final class SessionPlayerDecks implements PlayerDecks {

    private final GameSession session;

    SessionPlayerDecks(GameSession session) {
        this.session = session;
    }

    @Override
    public PlayerMat.DamageReplacement activateDamageCard(Robot robot, int registerNumber) {
        return session.getPlayerMat(robot.getPlayerId()).activateDamageCard(registerNumber);
    }

    @Override
    public PlayerMat.DamageReplacement activateTrojanHorse(Robot robot, int registerNumber) {
        return session.getPlayerMat(robot.getPlayerId()).activateTrojanHorse(registerNumber);
    }

    @Override
    public PlayerMat.DamageReplacement playTopCard(Robot robot) {
        return session.getPlayerMat(robot.getPlayerId()).playTopCard();
    }

    @Override
    public void activateWorm(Robot robot, int registerNumber) {
        session.getPlayerMat(robot.getPlayerId()).activateWorm(registerNumber);
    }

    @Override
    public void takeDamage(Robot robot, int count) {
        session.getPlayerMat(robot.getPlayerId()).takeDamage(Card.SPAM, count);
    }

    @Override
    public void discardRegistersFrom(Robot robot, int firstRegister) {
        session.getPlayerMat(robot.getPlayerId()).discardRegistersFrom(firstRegister);
    }
}
