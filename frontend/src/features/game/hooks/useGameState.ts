import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchGameSnapshot } from '../api/gameApi';
import { RoomRequestError } from '../api/roomApi';
import type { LiveGameState, RecoveredHand } from '../types/GameRecoveryResponse';
import { useGlobalSocket } from './useGlobalSocket';

interface GameView {
  gameId: string;
  state: LiveGameState | null;
  hand: RecoveredHand | undefined;
  synchronized: boolean;
  unavailable: boolean;
  error: string;
}

function emptyView(gameId: string): GameView {
  return { gameId, state: null, hand: undefined, synchronized: false, unavailable: false, error: '' };
}

function isGameState(value: unknown, gameId: string): value is LiveGameState {
  if (!value || typeof value !== 'object') return false;
  const state = value as LiveGameState;
  return (
    state.gameId === gameId &&
    Number.isSafeInteger(state.revision) &&
    state.revision > 0 &&
    Number.isInteger(state.round) &&
    Array.isArray(state.lockedInPlayerIds) &&
    !!state.readyPlayers &&
    typeof state.readyPlayers === 'object'
  );
}

/** Subscribe → receipt → private snapshot → newer public updates. No healthy-state polling. */
export function useGameState(gameId: string, enabled: boolean, preserveWhenDisabled = false) {
  const client = useGlobalSocket();
  const [view, setView] = useState(() => ({ connection: client, data: emptyView(gameId) }));
  const refreshRef = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => refreshRef.current?.(), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;
    let current = emptyView(gameId);
    let buffered: LiveGameState | null = null;
    let fetching = false;
    let refreshAgain = false;
    let subscribed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let receiptTimeout: ReturnType<typeof setTimeout> | undefined;
    let subscription: { unsubscribe: () => void } | undefined;

    function emit() {
      if (active) setView({ connection: client, data: { ...current } });
    }
    function needsHand(state: LiveGameState) {
      return (
        !current.hand ||
        current.hand.round !== state.round ||
        state.lockedInPlayerIds.includes(current.hand.hand.playerId) !== current.hand.hand.isLockedIn
      );
    }

    async function recover() {
      if (!active || current.unavailable || (client && !subscribed)) return;
      if (fetching) {
        refreshAgain = true;
        return;
      }
      clearTimeout(retry);
      fetching = true;
      current.synchronized = false;
      emit();
      try {
        const snapshot = await fetchGameSnapshot(gameId, controller.signal);
        if (!active) return;
        if (!isGameState(snapshot.state, gameId) || !snapshot.hand || !Array.isArray(snapshot.hand.cards)) {
          throw new Error('Invalid game snapshot');
        }
        if (!current.state || snapshot.state.revision >= current.state.revision) {
          current.state = snapshot.state;
          current.hand = { round: snapshot.state.round, hand: snapshot.hand };
        } else {
          refreshAgain = true;
        }
        if (buffered && buffered.revision > current.state!.revision) {
          const gap = buffered.revision > current.state!.revision + 1;
          current.state = buffered;
          refreshAgain ||= gap || needsHand(buffered);
        }
        buffered = null;
        current.synchronized = subscribed && !refreshAgain;
        current.error = subscribed ? '' : 'Connection lost. Reconnecting…';
      } catch (cause) {
        if (!active) return;
        if (cause instanceof RoomRequestError && [401, 403, 404].includes(cause.status)) {
          current.unavailable = true;
          current.hand = undefined;
          current.error = 'This game is no longer available to you.';
          if (client?.connected) subscription?.unsubscribe();
        } else {
          current.error = 'Unable to refresh the game. Reconnecting…';
          retry = setTimeout(() => void recover(), 1000);
        }
        refreshAgain = false;
      } finally {
        fetching = false;
        emit();
        if (active && refreshAgain) {
          refreshAgain = false;
          void recover();
        }
      }
    }

    function receive(body: string) {
      if (!active || current.unavailable) return;
      let next: unknown;
      try {
        next = JSON.parse(body);
      } catch {
        void recover();
        return;
      }
      if (!isGameState(next, gameId)) {
        void recover();
        return;
      }
      if (next.revision <= Math.max(current.state?.revision ?? 0, buffered?.revision ?? 0)) return;
      if (!subscribed || fetching || !current.state) {
        buffered = next;
        if (subscribed && !fetching) void recover();
        return;
      }
      const recoverHand = next.revision > current.state.revision + 1 || needsHand(next);
      current.state = next;
      current.synchronized = !recoverHand;
      emit();
      if (recoverHand) void recover();
    }

    refreshRef.current = () => {
      void recover();
    };
    const focus = () => {
      void recover();
    };
    window.addEventListener('focus', focus);
    window.addEventListener('online', focus);
    if (client?.connected) {
      const receipt = crypto.randomUUID();
      client.watchForReceipt(receipt, () => {
        if (!active) return;
        clearTimeout(receiptTimeout);
        subscribed = true;
        void recover();
      });
      subscription = client.subscribe(`/topic/game/${gameId}/state-update`, (message) => receive(message.body), { receipt });
      receiptTimeout = setTimeout(() => {
        if (!active || subscribed) return;
        current.error = 'Unable to connect to the game. Reconnecting…';
        emit();
        client.forceDisconnect();
      }, 10000);
    } else {
      // One offline snapshot lets the board remain visible; commands stay disabled.
      void recover();
    }
    return () => {
      active = false;
      refreshRef.current = null;
      controller.abort();
      clearTimeout(retry);
      clearTimeout(receiptTimeout);
      window.removeEventListener('focus', focus);
      window.removeEventListener('online', focus);
      if (client?.connected) subscription?.unsubscribe();
    };
  }, [gameId, enabled, client]);

  const visible =
    view.connection === client && view.data.gameId === gameId && (enabled || preserveWhenDisabled)
      ? view.data
      : emptyView(gameId);
  return { ...visible, synchronized: visible.synchronized && !!client?.connected, refresh };
}
