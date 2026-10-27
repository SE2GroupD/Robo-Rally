import { useRef, useState, type SubmitEvent } from 'react';
import { Navigate } from 'react-router-dom';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { TextInput } from '../../../foundation/components/text-input/TextInput';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { RoomSession } from '../components/room/RoomSession';
import { ReadyHold, StartCountdown } from '../components/room/start-countdown/StartCountdown';
import { useStartCountdown } from '../hooks/useStartCountdown';
import { JoinAlert } from '../components/room/join-alert/JoinAlert';
import { joinRoom, RoomFullError, type JoinedRoom } from '../api/roomApi';

interface JoinBattlePageProps {
  username: string;
  room: JoinedRoom | null;
  onJoined: (room: JoinedRoom) => void;
  onBack: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function JoinBattlePage({ username, room, onJoined, onBack, onRoomChange }: JoinBattlePageProps) {
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const [errorTitle, setErrorTitle] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const joining = useRef(false);
  const countdown = useStartCountdown(room?.status);

  if (countdown.enterGame) {
    // The countdown's last frame stays up until the game screen takes over, so nothing flickers between.
    return (
      <>
        <ReadyHold />
        <Navigate to="/game" replace />
      </>
    );
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joining.current) return;
    const code = roomCode.trim();
    if (!code) {
      setErrorTitle('');
      setError('Enter a room code.');
      return;
    }

    joining.current = true;
    setIsJoining(true);
    setError('');
    try {
      onJoined(await joinRoom(code, username));
    } catch (cause) {
      setErrorTitle(cause instanceof RoomFullError ? "Arena's full!" : "Can't join this room");
      setError(
        cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : 'Could not join the room. Please try again.',
      );
    } finally {
      joining.current = false;
      setIsJoining(false);
    }
  }

  return (
    <MenuScreen
      img={roboRallyImage}
      subtitle={`Pilot ${username}`}
      title={room ? 'Battle Room' : 'Join Battle'}
      panelClassName={room ? 'max-w-6xl' : undefined}
    >
      {room ? (
        <RoomSession initialRoom={room} onLeft={onBack} onRoomChange={onRoomChange} />
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <p className="m-0 text-center text-text-muted">Enter the room code shared by your host.</p>
          <TextInput
            label="Room code"
            name="roomCode"
            value={roomCode}
            onChange={(event) => {
              setRoomCode(event.target.value);
              setError('');
            }}
            disabled={isJoining}
            autoComplete="off"
            spellCheck={false}
            required
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'join-error' : undefined}
          />
          {error && <JoinAlert id="join-error" title={errorTitle} message={error} />}
          {isJoining && <output className="m-0 text-center">Joining room…</output>}
          <Button className="w-full" type="submit" size="large" disabled={isJoining}>
            {error ? 'Try Again' : 'Join Room'}
          </Button>
        </form>
      )}
      {!room && (
        <Button className="w-full" onClick={onBack} disabled={isJoining} variant="secondary">
          Back to Menu
        </Button>
      )}
      {countdown.counting && <StartCountdown onDone={countdown.finish} />}
    </MenuScreen>
  );
}
