import { useState, useEffect, useRef } from 'react';
import { fetchPlayerHand, finishActivation, submitProgramRegister } from '../api/gameApi';
import { useRegisterProgressReport } from './useRegisterProgressReport';
import { canProgramInRegister } from '../data/registerRules';
import type { RecoveredHand } from '../types/GameRecoveryResponse';
import type { PlayerHandDto } from '../types/PlayerHandDto';
import type { CardType } from '../types/CardType';

interface SelectedCard {
  card: CardType;
  handIndex: number;
}

function emptySelection() {
  return {
    hand: Array<CardType | null>(9).fill(null),
    registers: Array<SelectedCard | null>(5).fill(null),
  };
}

/**
 * `round` is the round being programmed (null = not ready, e.g. a replay is
 * playing). Live games supply an atomic recovered hand; standalone consumers
 * can omit it to fetch their hand when the room or round changes.
 */
export function useProgramming(
  roomId: string,
  round: number | null,
  recovered?: RecoveredHand | null,
  enabled = true,
  onSettled?: () => void,
) {
  const [selection, setSelection] = useState(emptySelection);
  const [isLockedIn, setIsLockedIn] = useState(false);
  const [installedKey, setInstalledKey] = useState<string | null>(null);
  const operationKey = `${roomId}/${round}`;
  const [submission, setSubmission] = useState({ key: '', pending: false });
  const isSubmitting = submission.key === operationKey && submission.pending;
  const submissionPending = useRef(false);
  const generation = useRef(operationKey);
  const [error, setError] = useState('');
  const recoveredKey = recovered === undefined ? undefined : JSON.stringify(recovered);
  const [drawPileCount, setDrawPileCount] = useState(0);
  const [discardPileCount, setDiscardPileCount] = useState(0);
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });

  useEffect(() => {
    if (round === null) return;
    let active = true;
    function install(data: PlayerHandDto) {
      if (!active) return;
      setError('');
      setIsLockedIn(data.isLockedIn);
      const newHand: (CardType | null)[] = Array.from({ length: 9 }, (_, index) => data.cards[index] ?? null);
      const newRegisters = Array.from({ length: 5 }, (_, index) => {
        const card = data.isLockedIn ? data.lockedRegisters[index] : data.draftRegisters?.[index];
        if (!card) return null;
        if (data.isLockedIn) return { card, handIndex: -1 };
        const handIndex = newHand.indexOf(card);
        if (handIndex < 0) return null;
        newHand[handIndex] = null;
        return { card, handIndex };
      });
      setSelection({ hand: newHand, registers: newRegisters });
      setInstalledKey(operationKey);
      setDrawPileCount(data.drawPileCount);
      setDiscardPileCount(data.discardPileCount);
    }
    if (recoveredKey !== undefined) {
      const snapshot: RecoveredHand | null = JSON.parse(recoveredKey);
      if (snapshot?.round === round) {
        install(snapshot.hand);
        // The server deals the next hand only once the activation has been shown, so an empty one is still to come.
        if (!snapshot.hand.isLockedIn && snapshot.hand.cards.length === 0) {
          void finishActivation(roomId, round)
            .catch(console.error)
            .finally(() => settled.current?.());
        }
      }
    } else {
      void fetchPlayerHand(roomId)
        .then(install)
        .catch((err) => {
          if (active) {
            console.error(err);
            setError('Could not load your hand.');
          }
        });
    }
    return () => {
      active = false;
    };
  }, [roomId, round, recoveredKey, operationKey]);

  useEffect(() => {
    generation.current = operationKey;
    submissionPending.current = false;
    return () => {
      generation.current = '';
    };
  }, [operationKey]);

  const locked = isLockedIn || round === null || !enabled || (recovered !== undefined && recovered?.round !== round);

  // Draft cards are sent privately; other players only receive their count.
  useRegisterProgressReport(
    roomId,
    round,
    selection.registers.map((slot) => slot?.card ?? null),
    !locked && installedKey === operationKey,
  );

  const placeCardInRegister = (handIndex: number, targetIndex?: number) => {
    if (locked || submissionPending.current) return;
    setSelection((current) => {
      const card = current.hand[handIndex];
      if (!card) return current;
      const registerIndex =
        targetIndex ?? current.registers.findIndex((slot, index) => slot === null && canProgramInRegister(card, index));
      const previous = current.registers[registerIndex];
      if (registerIndex === -1 || (targetIndex !== undefined && !previous) || !canProgramInRegister(card, registerIndex)) {
        return current;
      }
      const hand = [...current.hand];
      const registers = [...current.registers];
      hand[handIndex] = null;
      if (previous) hand[previous.handIndex] = previous.card;
      registers[registerIndex] = { card, handIndex };
      return { hand, registers };
    });
  };

  const returnCardToHand = (registerIndex: number) => {
    if (locked || submissionPending.current) return;
    setSelection((current) => {
      const selected = current.registers[registerIndex];
      if (!selected) return current;
      const hand = [...current.hand];
      const registers = [...current.registers];
      hand[selected.handIndex] = selected.card;
      registers[registerIndex] = null;
      return { hand, registers };
    });
  };

  const moveRegisterCard = (sourceIndex: number, targetIndex: number) => {
    if (locked || submissionPending.current || sourceIndex === targetIndex) return;
    setSelection((current) => {
      const source = current.registers[sourceIndex];
      const target = current.registers[targetIndex];
      if (!source || target === undefined) return current;
      const registers = [...current.registers];
      registers[sourceIndex] = target;
      registers[targetIndex] = source;
      if (registers.some((slot, index) => slot && !canProgramInRegister(slot.card, index))) return current;
      return { ...current, registers };
    });
  };

  const clearProgram = () => {
    if (locked || submissionPending.current) return;
    setSelection((current) => {
      const hand = [...current.hand];
      current.registers.forEach((selected) => {
        if (selected) hand[selected.handIndex] = selected.card;
      });
      return { hand, registers: emptySelection().registers };
    });
  };

  const submitProgram = async () => {
    if (locked || submissionPending.current) return false;
    const cards = selection.registers.flatMap((slot) => (slot ? [slot.card] : []));
    if (cards.length !== 5) return false;
    const version = generation.current;
    setError('');
    submissionPending.current = true;
    setSubmission({ key: operationKey, pending: true });
    try {
      await submitProgramRegister(roomId, { registers: cards, expectedRound: round! });
      if (version !== generation.current) return false;
      setIsLockedIn(true);
      return true;
    } catch (err) {
      console.error(err);
      console.warn('Failed to lock in registers.');
      if (version === generation.current) setError('Could not lock your program. Refreshing the game…');
      return false;
    } finally {
      if (version === generation.current) {
        submissionPending.current = false;
        setSubmission({ key: operationKey, pending: false });
        onSettled?.();
      }
    }
  };

  return {
    error,
    hand: selection.hand,
    registers: selection.registers.map((slot) => slot?.card ?? null),
    isLockedIn: isLockedIn && installedKey === operationKey,
    isUnavailable: locked && !(isLockedIn && installedKey === operationKey),
    isSubmitting,
    drawPileCount,
    discardPileCount,
    placeCardInRegister,
    returnCardToHand,
    moveRegisterCard,
    clearProgram,
    submitProgram,
  };
}
