import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { ProfileMenu } from '../components/ProfileMenu';

interface MainMenuPageProps {
  username: string;
  onLogout: () => void;
  onChangePassword: () => void;
  onStartGame: () => void;
  onStartPlatform: () => void;
  onHostBattle: () => void;
  onJoinBattle: () => void;
  onMatchHistory: () => void;
  onProfile: () => void;
  /** Shown when the player stepped away from an ongoing match and can jump back in. */
  rejoinRoomCode?: string;
  onRejoinGame?: () => void;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  /** The picture that stands for the player (avatar, else favourite robot), shown in the profile circle. */
  pictureSrc?: string;
}

export function MainMenuPage({
  onLogout,
  onChangePassword,
  onStartGame,
  onStartPlatform,
  onHostBattle,
  onJoinBattle,
  onMatchHistory,
  onProfile,
  rejoinRoomCode,
  onRejoinGame,
  isGuest = false,
  pictureSrc,
  username,
}: MainMenuPageProps) {
  return (
    <MenuScreen
      img={roboRallyImage}
      subtitle={`Pilot ${username}`}
      title="Main Menu"
      topRight={
        <ProfileMenu
          username={username}
          pictureSrc={pictureSrc}
          isGuest={isGuest}
          onEditProfile={onProfile}
          onChangePassword={onChangePassword}
          onLogout={onLogout}
        />
      }
    >
      <div className="flex flex-col gap-3">
        {onRejoinGame && (
          <Button className="w-full" onClick={onRejoinGame} size="large">
            {rejoinRoomCode ? `Rejoin Ongoing Game (${rejoinRoomCode})` : 'Rejoin Ongoing Game'}
          </Button>
        )}

        <Button className="w-full" onClick={onStartGame} size="large" variant={onRejoinGame ? 'secondary' : 'primary'}>
          Start Training Run
        </Button>

        <Button className="w-full" onClick={onStartPlatform} size="large" variant="secondary">
          Public Rooms
        </Button>

        <Button className="w-full" onClick={onHostBattle} size="large" variant="secondary">
          Host Battle
        </Button>

        <Button className="w-full" onClick={onJoinBattle} size="large" variant="secondary">
          Join Battle
        </Button>

        <Button className="w-full" onClick={onMatchHistory} size="large" variant="secondary">
          Match History
        </Button>
      </div>
    </MenuScreen>
  );
}
