import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { ProfileMenu } from '../components/ProfileMenu';

interface MainMenuPageProps {
  username: string;
  onLogout: () => void;
  onChangePassword: () => void;
  onDeleteAccount: () => void;
  onStartGame: () => void;
  onHostBattle: () => void;
  onJoinBattle: () => void;
  onMatchHistory: () => void;
  onCreateMap?: () => void;
  onProfile: () => void;
  /** Shown when the player stepped away from an ongoing match and can jump back in. */
  rejoinRoomCode?: string;
  onRejoinGame?: () => void;
  onQuitGame?: () => void;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  /** The picture that stands for the player (avatar, else favourite robot), shown in the profile circle. */
  pictureSrc?: string;
}

export function MainMenuPage({
  onLogout,
  onChangePassword,
  onDeleteAccount,
  onStartGame,
  onHostBattle,
  onJoinBattle,
  onMatchHistory,
  onCreateMap,
  onProfile,
  rejoinRoomCode,
  onRejoinGame,
  onQuitGame,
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
          onDeleteAccount={onDeleteAccount}
        />
      }
    >
      <div className="flex flex-col gap-3">
        {onRejoinGame && (
          <div className="flex gap-2">
            <Button className="flex-1" onClick={onRejoinGame} size="large">
              {rejoinRoomCode ? `Rejoin Ongoing Game (${rejoinRoomCode})` : 'Rejoin Ongoing Game'}
            </Button>
            {onQuitGame && (
              <Button onClick={onQuitGame} size="large" variant="secondary">
                Quit
              </Button>
            )}
          </div>
        )}

        <Button className="w-full" onClick={onStartGame} size="large" variant={onRejoinGame ? 'secondary' : 'primary'}>
          Start Training Run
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

        <Button className="w-full" onClick={onCreateMap} size="large" variant="secondary">
          Create Map
        </Button>
      </div>
    </MenuScreen>
  );
}
