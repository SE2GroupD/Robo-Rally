import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAppNavigation } from './app/useAppNavigation';
import { ChangePasswordPage } from './features/auth/pages/ChangePasswordPage';
import { DeleteAccountDialog } from './features/auth/components/DeleteAccountDialog';
import { LoginPage } from './features/auth/pages/LoginPage';
import { MainMenuPage } from './features/menu/pages/MainMenuPage';
import { GamePage } from './features/game/pages/GamePage';
import { HostBattlePage } from './features/game/pages/HostBattlePage';
import { JoinBattlePage } from './features/game/pages/JoinBattlePage';
import { MatchHistoryPage } from './features/game/pages/MatchHistoryPage';
import { SavedMatchReplayPage } from './features/game/pages/SavedMatchReplayPage';
import { ProfilePage } from './features/game/pages/ProfilePage';
import { CreateMapPage } from './features/game/pages/CreateMapPage';
import { MenuScreen } from './shared/components/menu-screen/MenuScreen';
import { VerifyEmailForm } from './features/auth/pages/VerifyEmailForm';
import { ResetPasswordForm } from './features/auth/pages/ResetPasswordForm';
import { ForgotPasswordForm } from './features/auth/pages/ForgotPasswordForm';
import { RegisterForm } from './features/auth/components/RegisterForm';
import roboRallyImage from './assets/hero.png';
import { neon } from './features/auth/lib/neon';
import { useProfilePicture } from './features/game/hooks/useProfilePicture';
import { useRoomManager } from './features/game/hooks/useRoomManager';
import { preloadBoard3D } from './features/game/components/map/board-3d/preload';
import { lazy, Suspense, useEffect, useState } from 'react';

const MenuAttractScene = lazy(() => import('./features/game/components/map/board-3d/MenuAttractScene'));

function MenuBackdrop() {
  return (
    <Suspense fallback={null}>
      <MenuAttractScene />
    </Suspense>
  );
}

function App() {
  const { navigate } = useAppNavigation();
  const location = useLocation();
  const [deletingAccount, setDeletingAccount] = useState(false);

  const { data: session, isPending } = neon.useSession();
  const user = session?.user;

  const playerInfo = user ? { username: user.name || user.email?.split('@')[0] || 'Unknown Pilot' } : null;

  const menuRedirect = <Navigate to="/main-menu" replace />;
  const loginRedirect = <Navigate to="/login" replace />;

  const roomManager = useRoomManager({ username: playerInfo?.username, pathname: location.pathname, navigate });

  // A signed-in pilot is a game away, so the 3D board gets ready in the background.
  const signedIn = Boolean(user);
  // The profile circle on the main menu shows the picture the pilot chose, loaded each time they arrive there.
  const profilePictureSrc = useProfilePicture(signedIn && location.pathname === '/main-menu');
  const on3DRoute = location.pathname === '/game' || location.pathname.endsWith('/replay');
  useEffect(() => {
    if (signedIn && !on3DRoute) preloadBoard3D();
  }, [signedIn, on3DRoute]);

  if (isPending) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">Loading...</div>;
  }

  const handleLogout = async () => {
    await roomManager.leaveActiveRoom();
    await neon.signOut();
    navigate('/login');
  };

  return (
    <Routes>
      <Route path="/" element={playerInfo ? menuRedirect : <Navigate to="/login" replace />} />

      <Route
        path="/login"
        element={
          playerInfo ? (
            menuRedirect
          ) : (
            <MenuScreen
              img={roboRallyImage}
              showLogo
              backgroundScene={<MenuBackdrop />}
              className="lg:justify-start lg:px-[7vw]"
              subtitle="Authenticate"
              title="Pilot Login"
              panelClassName="max-w-md w-full"
            >
              <LoginPage />
            </MenuScreen>
          )
        }
      />

      <Route
        path="/register"
        element={
          playerInfo ? (
            menuRedirect
          ) : (
            <MenuScreen img={roboRallyImage} subtitle="Enlist as a Pilot" title="Pilot Login" panelClassName="max-w-md w-full">
              <RegisterForm />
            </MenuScreen>
          )
        }
      />

      <Route
        path="/forgot-password"
        element={
          playerInfo ? (
            menuRedirect
          ) : (
            <MenuScreen img={roboRallyImage} subtitle="Recover Access" title="Pilot Login" panelClassName="max-w-md w-full">
              <ForgotPasswordForm />
            </MenuScreen>
          )
        }
      />

      <Route
        path="/reset-password"
        element={
          playerInfo ? (
            menuRedirect
          ) : (
            <MenuScreen img={roboRallyImage} subtitle="Verify Reset Code" title="Pilot Login" panelClassName="max-w-md w-full">
              <ResetPasswordForm />
            </MenuScreen>
          )
        }
      />

      <Route
        path="/verify-email"
        element={
          playerInfo ? (
            menuRedirect
          ) : (
            <MenuScreen img={roboRallyImage} subtitle="Account Security" title="Verify Email" panelClassName="max-w-md w-full">
              <VerifyEmailForm />
            </MenuScreen>
          )
        }
      />

      <Route
        path="/change-password"
        element={
          playerInfo ? (
            <MenuScreen img={roboRallyImage} subtitle="Account Security" title="Change Password" panelClassName="max-w-md w-full">
              <ChangePasswordPage />
            </MenuScreen>
          ) : (
            loginRedirect
          )
        }
      />

      <Route
        path="/main-menu"
        element={
          playerInfo ? (
            <>
              <MainMenuPage
                backgroundScene={<MenuBackdrop />}
                onStartGame={roomManager.startSoloGame}
                onHostBattle={roomManager.hostBattle}
                onJoinBattle={roomManager.joinBattle}
                onMatchHistory={() => navigate('/history')}
                onCreateMap={() => navigate('/create-map')}
                onProfile={() => navigate('/profile')}
                ongoingGames={roomManager.rejoinRooms.map((room) => ({
                  gameId: room.gameId,
                  roomCode: room.roomCode,
                  paused: room.paused,
                  pauseEndsAtEpochMs: room.pauseEndsAtEpochMs,
                  training: room.training,
                }))}
                onRejoinGameById={roomManager.rejoinActiveGame}
                onQuitGameById={(gameId) => void roomManager.quitActiveGame(gameId)}
                pictureSrc={profilePictureSrc}
                onChangePassword={() => navigate('/change-password')}
                onLogout={handleLogout}
                onDeleteAccount={() => setDeletingAccount(true)}
                username={playerInfo.username}
              />
              {deletingAccount && (
                <DeleteAccountDialog
                  onCancel={() => setDeletingAccount(false)}
                  onDeleted={async () => {
                    setDeletingAccount(false);
                    await handleLogout();
                  }}
                />
              )}
            </>
          ) : (
            loginRedirect
          )
        }
      />

      <Route path="/start-platform" element={playerInfo ? <Navigate to="/join-battle" replace /> : loginRedirect} />

      <Route
        path="/history"
        element={
          playerInfo ? (
            <MatchHistoryPage
              username={playerInfo.username}
              onBack={() => navigate('/main-menu')}
              onWatchReplay={(matchId) => navigate(`/history/${matchId}/replay`)}
            />
          ) : (
            loginRedirect
          )
        }
      />

      <Route path="/create-map" element={playerInfo ? <CreateMapPage onBack={roomManager.returnToMenu} /> : loginRedirect} />

      <Route
        path="/history/:matchId/replay"
        element={playerInfo ? <SavedReplayRoute onBack={() => navigate('/history')} /> : loginRedirect}
      />

      <Route
        path="/profile"
        element={
          playerInfo ? <ProfilePage username={playerInfo.username} onBack={() => navigate('/main-menu')} /> : loginRedirect
        }
      />

      <Route
        path="/game"
        element={
          playerInfo ? (
            <GamePage
              room={roomManager.activeRoom}
              isStarting={roomManager.isStartingSolo}
              error={roomManager.soloError}
              onRetry={roomManager.startSoloGame}
              onBack={roomManager.returnToMenu}
              onStepAway={roomManager.stepAwayToMenu}
              otherPausedRooms={roomManager.otherPausedRooms}
              onRejoinPausedGame={roomManager.rejoinActiveGame}
              onRefreshPausedRooms={() => void roomManager.refreshActiveRooms()}
            />
          ) : (
            loginRedirect
          )
        }
      />

      <Route
        path="/host-battle"
        element={
          playerInfo ? (
            <HostBattlePage
              username={playerInfo.username}
              room={roomManager.hostRoom}
              error={roomManager.roomError}
              onCreate={roomManager.createHostRoom}
              onBack={roomManager.returnToMenu}
              onRoomChange={roomManager.setHostRoom}
              otherPausedRooms={roomManager.otherPausedRooms}
              onRejoinPausedGame={roomManager.rejoinActiveGame}
              onRefreshPausedRooms={() => void roomManager.refreshActiveRooms()}
            />
          ) : (
            loginRedirect
          )
        }
      />

      <Route
        path="/join-battle"
        element={
          playerInfo ? (
            <JoinBattlePage
              username={playerInfo.username}
              room={roomManager.joinedRoom}
              onJoined={roomManager.joinPublicRoom}
              onBack={roomManager.returnToMenu}
              onRoomChange={roomManager.setJoinedRoom}
              otherPausedRooms={roomManager.otherPausedRooms}
              onRejoinPausedGame={roomManager.rejoinActiveGame}
              onRefreshPausedRooms={() => void roomManager.refreshActiveRooms()}
            />
          ) : (
            loginRedirect
          )
        }
      />

      <Route path="*" element={<Navigate to={playerInfo ? '/main-menu' : '/'} replace />} />
    </Routes>
  );
}

function SavedReplayRoute({ onBack }: { onBack: () => void }) {
  const { matchId } = useParams();
  return matchId ? <SavedMatchReplayPage matchId={matchId} onBack={onBack} /> : <Navigate to="/history" replace />;
}

export default App;
