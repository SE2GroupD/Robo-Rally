import { useState } from 'react';
import { hasMissingSelections, roomStartBlockReason } from '../data/roomReadiness';
import {
  startRoom,
  fetchRoom,
  IncompleteSelectionsError,
  setRoomVisibility,
  setMaxPlayers,
  setDeckOptions,
  selectRobot,
  setRobotName,
  suggestRobotName as requestRobotName,
  updateRoomSetup,
  RoomRequestError,
  type DeckOptions,
  type JoinedRoom,
} from '../api/roomApi';
import type { useRoomSession } from './useRoomSession';
import { useRobotNamePool } from './useRobotNamePool';

export function useRoomSetup(session: ReturnType<typeof useRoomSession>) {
  const { room, runAction, setError } = session;
  const [setupError, setSetupError] = useState('');
  const [robotNameError, setRobotNameError] = useState('');
  const [confirmingStart, setConfirmingStart] = useState(false);
  const isHost = room.playerId === room.hostPlayerId;
  const currentPlayer = room.players.find((player) => player.playerId === room.playerId);
  const selectedAvatarId = currentPlayer?.avatarId ?? null;
  const robotName = currentPlayer?.robotName ?? '';
  const livePool = useRobotNamePool(room.gameId);
  // Combine the last room refresh with live updates; a name only counts as taken when another player holds it.
  const takenRobotNames = [
    ...new Set(
      [...(room.reservedRobotNames ?? []), ...livePool, ...room.players]
        .filter((entry) => entry.playerId !== room.playerId && entry.robotName)
        .map((entry) => entry.robotName as string),
    ),
  ];
  const takenAvatarIds = room.players
    .filter((player) => player.playerId !== room.playerId && player.avatarId !== null)
    .map((player) => player.avatarId as number);
  const startBlockReason = roomStartBlockReason(room.players);
  const missingSelections = hasMissingSelections(room.players);
  if (confirmingStart && (startBlockReason || !missingSelections || room.status !== 'WAITING')) {
    setConfirmingStart(false);
  }
  // Updates the current player in a preview of the room.
  const withMe = (current: JoinedRoom, change: Partial<JoinedRoom['players'][number]>) => ({
    ...current,
    players: current.players.map((player) => (player.playerId === current.playerId ? { ...player, ...change } : player)),
  });
  const start = (confirmed = false) => {
    if (!isHost || startBlockReason || room.status !== 'WAITING' || session.busy) return;
    if (missingSelections && !confirmed) {
      setConfirmingStart(true);
      return;
    }
    setConfirmingStart(false);
    return runAction(
      async () => {
        try {
          return await (confirmed ? startRoom(room, true) : startRoom(room));
        } catch (cause) {
          if (confirmed || !(cause instanceof IncompleteSelectionsError)) throw cause;
          // A selection changed after the host saw a complete lobby.
          const current = await fetchRoom(room, AbortSignal.timeout(10000));
          if (current.status === 'WAITING' && !roomStartBlockReason(current.players)) {
            if (hasMissingSelections(current.players)) setConfirmingStart(true);
            else setError('The selections changed. Everyone is ready now. Select Start Battle again.');
          }
          return current;
        }
      },
      () => setError('Could not start. Please try again.'),
    );
  };
  const changeVisibility = (publicRoom: boolean) => {
    if (publicRoom === Boolean(room.publicRoom)) return;
    return runAction(
      () => setRoomVisibility(room, publicRoom),
      () => setError('Could not change room visibility. Please try again.'),
      (current) => ({ ...current, publicRoom }),
    );
  };
  const changeMaxPlayers = (maxPlayers: number) => {
    if (maxPlayers === room.maxPlayers) return;
    return runAction(
      () => setMaxPlayers(room, maxPlayers),
      (cause) => {
        setError(
          cause instanceof RoomRequestError && cause.status === 409
            ? 'The limit cannot be lower than the players already in the room.'
            : 'Could not change the player limit. Please try again.',
        );
      },
      (current) => ({ ...current, maxPlayers }),
    );
  };
  const changeDeckOptions = (change: DeckOptions) => {
    // Both options are sent, so a change to one cannot undo the other.
    const options = {
      wormInStartingDecks: Boolean(room.wormInStartingDecks),
      trojanHorseInStartingDecks: Boolean(room.trojanHorseInStartingDecks),
      ...change,
    };
    return runAction(
      () => setDeckOptions(room, options),
      () => setError('Could not change the damage cards. Please try again.'),
      (current) => ({ ...current, ...options }),
    );
  };
  const chooseRobot = (avatarId: number) =>
    runAction(
      () => selectRobot(room, avatarId),
      (cause) => {
        setError(
          cause instanceof RoomRequestError && cause.status === 409
            ? 'That robot has already been selected.'
            : 'Could not select robot. Please try again.',
        );
      },
      (current) => withMe(current, { avatarId }),
    );
  const renameRobot = (name: string) => {
    setRobotNameError('');
    return runAction(
      () => setRobotName(room, name),
      (cause) => {
        const status = cause instanceof RoomRequestError ? cause.status : 0;
        setRobotNameError(
          status === 400
            ? 'Robot name must be 1 to 20 characters.'
            : status === 409
              ? 'Another robot in this room already has that name.'
              : 'Could not rename your robot. Please try again.',
        );
      },
    );
  };
  const suggestRobotName = async () => {
    setRobotNameError('');
    try {
      return await requestRobotName(room);
    } catch {
      setRobotNameError('Could not suggest a name. Please try again.');
    }
  };
  const updateSetup = (
    action: 'map' | 'start-tile',
    value: { mapId: string } | { mapId: string; position: { x: number; y: number } | null },
  ) => {
    setSetupError('');
    return runAction(
      () => updateRoomSetup(room, action, value),
      (cause) => {
        setSetupError(
          cause instanceof RoomRequestError && cause.status === 409
            ? 'The tile is taken or the setup changed. Choose an available tile after the room refreshes.'
            : 'Could not update your selection. Please try again.',
        );
      },
      (current) =>
        'position' in value
          ? withMe(current, { startPosition: value.position })
          : // A new map clears everyone's start tile.
            { ...current, mapId: value.mapId, players: current.players.map((player) => ({ ...player, startPosition: null })) },
    );
  };
  return {
    isHost,
    selectedAvatarId,
    takenAvatarIds,
    robotName,
    robotNameError,
    takenRobotNames,
    suggestRobotName,
    setupError,
    startBlockReason,
    missingSelections,
    confirmingStart,
    cancelStart: () => setConfirmingStart(false),
    start,
    changeVisibility,
    changeMaxPlayers,
    changeDeckOptions,
    chooseRobot,
    renameRobot,
    updateSetup,
  };
}
