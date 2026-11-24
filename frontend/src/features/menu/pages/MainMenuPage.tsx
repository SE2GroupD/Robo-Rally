import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';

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
  username,
}: MainMenuPageProps) {
  return (
    <MenuScreen img={roboRallyImage} subtitle={`Pilot ${username}`} title="Main Menu">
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

        <Button
          aria-describedby={isGuest ? 'profile-guest-note' : undefined}
          className="w-full"
          disabled={isGuest}
          onClick={onProfile}
          size="large"
          variant="secondary"
        >
          My Profile
        </Button>
        {isGuest && (
          <p className="m-0 text-center text-sm text-text-muted" id="profile-guest-note">
            You need to log in to edit your profile.
          </p>
        )}
      </div>

      <Button className="w-full" onClick={onChangePassword} variant="secondary">
        Change Password
      </Button>
      <Button className="w-full" onClick={onLogout} variant="secondary">
        Log Out
      </Button>
    </MenuScreen>
  );
}
