import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { ProfileCircle } from '../components/ProfileCircle';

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
        <div className="flex flex-col items-end gap-2">
          <ProfileCircle username={username} pictureSrc={pictureSrc} isGuest={isGuest} onClick={onProfile} />
          <Button className="bg-black/50 uppercase tracking-wider" onClick={onLogout} size="small" variant="secondary">
            Log Out
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Button className="w-full" onClick={onStartGame} size="large">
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

      <Button className="w-full" onClick={onChangePassword} variant="secondary">
        Change Password
      </Button>
    </MenuScreen>
  );
}
