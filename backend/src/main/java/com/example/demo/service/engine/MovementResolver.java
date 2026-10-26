package com.example.demo.service.engine;

import com.example.demo.model.CardType;
import com.example.demo.model.GameBoard;
import com.example.demo.model.ResolutionPhase;
import com.example.demo.model.Robot;

import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;

/**
 * Resolves one round register by register by running each ActivationPhase in order.
 * The individual rules live in game.phase; to add one (board lasers, robot lasers,
 * energy spaces, pits...) write a new ActivationPhase and add it to the list.
 */
public class MovementResolver {

    private static final int REGISTER_COUNT = 5;

    @FunctionalInterface
    public interface RegisterCallback {
        /**
         * Called after every step of every register, in activation order.
         * cardsPlayed is only filled for the CARD phase (the card as programmed,
         * so AGAIN stays AGAIN).
         */
        void onPhaseResolved(int registerNumber, ResolutionPhase phase, Map<Robot, CardType> cardsPlayed);
    }

    private final List<ActivationPhase> phases;

    /** The standard rules. */
    public MovementResolver() {
        this(standardPhases());
    }

    /** Custom rule set, e.g. {@code standardPhases()} plus a new phase. */
    public MovementResolver(List<ActivationPhase> phases) {
        this.phases = List.copyOf(phases);
    }

    /** Activation order of one register. */
    public static List<ActivationPhase> standardPhases() {
        return List.of(
                new CardPhase(),
                new ExpressBeltPhase(),
                new BeltPhase(),
                new PushPanelPhase(),
                new GearPhase());
                // new BoardLaserPhase(),
                // new RobotLaserPhasae(),
                // new EnergySpacePhase();
    }

    public void resolveRound(GameBoard board, Map<Robot, List<CardType>> programmedRegisters,
                             RegisterCallback callback) {
        resolveRound(board, programmedRegisters, callback, () -> true);
    }

    public void resolveRound(GameBoard board, Map<Robot, List<CardType>> programmedRegisters,
                             RegisterCallback callback, BooleanSupplier shouldContinue) {
        RoundContext ctx = new RoundContext(board, programmedRegisters);

        for (int registerNumber = 1; registerNumber <= REGISTER_COUNT; registerNumber++) {
            ctx.startRegister(registerNumber);
            for (ActivationPhase phase : phases) {
                phase.activate(ctx);
                Map<Robot, CardType> played = ctx.drainPlayed();
                if (callback != null) callback.onPhaseResolved(registerNumber, phase.type(), played);
            }
            if (!shouldContinue.getAsBoolean()) {
                return;
            }
        }
    }
}
