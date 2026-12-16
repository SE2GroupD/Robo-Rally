import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { BrandLogo } from '../../../shared/components/menu-screen/BrandLogo';
import { OngoingGamesSection, type OngoingGameSummary } from '../components/OngoingGamesSection';
import { ProfileMenu } from '../components/ProfileMenu';
import type { ReactNode } from 'react';

export type { OngoingGameSummary };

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
  /** Ongoing or paused matches the player can rejoin or quit independently. */
  ongoingGames?: OngoingGameSummary[];
  onRejoinGameById?: (gameId: string) => void;
  onQuitGameById?: (gameId: string) => void;
  /** Shown when the player stepped away from a single ongoing match and can jump back in. */
  rejoinRoomCode?: string;
  onRejoinGame?: () => void;
  onQuitGame?: () => void;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  /** The picture that stands for the player (avatar, else favourite robot), shown in the profile circle. */
  pictureSrc?: string;
  backgroundScene?: ReactNode;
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
  ongoingGames,
  onRejoinGameById,
  onQuitGameById,
  rejoinRoomCode,
  onRejoinGame,
  onQuitGame,
  isGuest = false,
  pictureSrc,
  username,
  backgroundScene,
}: MainMenuPageProps) {
  const hasOngoingList = Boolean(ongoingGames && ongoingGames.length > 0 && onRejoinGameById);
  const hasAnyRejoin = hasOngoingList || Boolean(onRejoinGame);
  return (
    <MenuScreen
      img={roboRallyImage}
      backgroundScene={backgroundScene}
      className="lg:justify-start lg:px-[7vw]"
      panelClassName="max-w-[470px] rounded-2xl border border-white/10 bg-[#0b1423]/95 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.6)] sm:p-8"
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
      <header className="mb-1">
        <BrandLogo className="w-64 max-w-full" />
        <div className="mt-5 flex items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="m-0 text-[10px] font-black uppercase tracking-[0.24em] text-cyan-300/80">Ready to race</p>
            <h1 className="mb-0 mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">Main Menu</h1>
          </div>
          <p
            className="m-0 max-w-[42%] truncate rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300"
            title={`Pilot ${username}`}
          >
            <span className="mr-1.5 text-amber-400" aria-hidden="true">
              ●
            </span>{' '}
            {`Pilot ${username}`}
          </p>
        </div>
      </header>
      <div className="flex flex-col gap-3">
        {hasOngoingList && ongoingGames && onRejoinGameById ? (
          <OngoingGamesSection games={ongoingGames} onRejoin={onRejoinGameById} onQuit={onQuitGameById} />
        ) : (
          onRejoinGame && (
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
          )
        )}

        <p className="mb-0 mt-2 text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">Choose your next run</p>
        <Button
          className="w-full rounded-xl border-amber-300 bg-amber-400 px-5 py-4 text-left text-slate-950 shadow-[0_10px_28px_rgba(245,158,11,0.18)] hover:bg-amber-300"
          onClick={onStartGame}
          size="large"
          variant={hasAnyRejoin ? 'secondary' : 'primary'}
        >
          <span className="flex items-center justify-between gap-3">
            <span>Start Training Run</span>
            <span className="text-xl" aria-hidden="true">
              ↗
            </span>
          </span>
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <Button
            className="rounded-xl border-white/15 bg-white/[0.04] py-4 text-slate-100 shadow-none hover:border-cyan-300/60 hover:bg-cyan-300/10"
            onClick={onHostBattle}
            size="large"
            variant="secondary"
          >
            Host Battle
          </Button>
          <Button
            className="rounded-xl border-white/15 bg-white/[0.04] py-4 text-slate-100 shadow-none hover:border-cyan-300/60 hover:bg-cyan-300/10"
            onClick={onJoinBattle}
            size="large"
            variant="secondary"
          >
            Join Battle
          </Button>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
          <Button
            className="rounded-lg border-transparent px-2 py-2 text-sm text-slate-400 shadow-none hover:bg-white/5 hover:text-white"
            onClick={onMatchHistory}
            variant="secondary"
          >
            Match History
          </Button>
          <Button
            className="rounded-lg border-transparent px-2 py-2 text-sm text-slate-400 shadow-none hover:bg-white/5 hover:text-white"
            onClick={onCreateMap}
            variant="secondary"
          >
            Create Map
          </Button>
        </div>
      </div>
    </MenuScreen>
  );
}
