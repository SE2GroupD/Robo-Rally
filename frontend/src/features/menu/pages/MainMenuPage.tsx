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
  onDeleteAccount,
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
    </MenuScreen>
  );
}
