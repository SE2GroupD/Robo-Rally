import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { ProfileEditor } from '../components/profile/ProfileEditor';
import { useMyProfile } from '../hooks/useMyProfile';

interface ProfilePageProps {
  username: string;
  onBack: () => void;
}

export function ProfilePage({ username, onBack }: ProfilePageProps) {
  const { profile, loadError, isSaving, saveError, saved, save, dismissMessages } = useMyProfile();

  return (
    <MenuScreen img={roboRallyImage} panelClassName="max-w-2xl" subtitle={`Pilot ${username}`} title="My Profile">
      {loadError ? (
        <p className="m-0 rounded border border-hazard/40 bg-hazard/10 p-3 text-sm text-hazard" role="alert">
          {loadError}
        </p>
      ) : profile ? (
        <ProfileEditor
          username={username}
          profile={profile}
          isSaving={isSaving}
          saveError={saveError}
          saved={saved}
          onSave={save}
          onEdit={dismissMessages}
        />
      ) : (
        <p className="m-0 text-center text-text-muted">Loading your profile…</p>
      )}
      <Button className="w-full" onClick={onBack} variant="secondary">
        Back to Menu
      </Button>
    </MenuScreen>
  );
}
