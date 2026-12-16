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

        <div className="mt-1 flex items-center justify-between">
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.24em] text-cyan-300/80">Multiplayer</p>
          <span aria-hidden="true" className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
            Choose your mission
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button
            aria-label="Host Battle"
            className="group relative min-h-32 overflow-hidden rounded-xl border-amber-300/80 bg-linear-to-br from-amber-300 to-amber-500 p-4 text-left text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.2)] transition-transform hover:-translate-y-0.5 hover:from-amber-200 hover:to-amber-400 motion-reduce:transform-none"
            onClick={onHostBattle}
          >
            <span className="flex h-full flex-col items-start justify-between gap-5">
              <span
                aria-hidden="true"
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-900/20 bg-slate-950/10 text-xl font-black"
              >
                +
              </span>
              <span>
                <span className="block text-base font-black">Host Battle</span>
                <span aria-hidden="true" className="mt-1 block text-xs font-semibold text-slate-800/75">
                  Create a room
                </span>
              </span>
            </span>
            <span aria-hidden="true" className="absolute bottom-4 right-4 text-xl transition-transform group-hover:translate-x-1">
              ↗
            </span>
          </Button>
          <Button
            aria-label="Join Battle"
            className="group relative min-h-32 overflow-hidden rounded-xl border-cyan-300/30 bg-linear-to-br from-slate-700/80 to-slate-900 p-4 text-left text-white shadow-[0_8px_24px_rgba(0,0,0,0.24)] transition-transform hover:-translate-y-0.5 hover:border-cyan-300/70 hover:bg-slate-700 motion-reduce:transform-none"
            onClick={onJoinBattle}
            variant="secondary"
          >
            <span className="flex h-full flex-col items-start justify-between gap-5">
              <span
                aria-hidden="true"
                className="grid h-9 w-9 place-items-center rounded-lg border border-cyan-300/25 bg-cyan-300/10 text-xl font-black text-cyan-200"
              >
                →
              </span>
              <span>
                <span className="block text-base font-black">Join Battle</span>
                <span aria-hidden="true" className="mt-1 block text-xs font-semibold text-slate-400">
                  Find a room
                </span>
              </span>
            </span>
            <span
              aria-hidden="true"
              className="absolute bottom-4 right-4 text-xl text-cyan-200 transition-transform group-hover:translate-x-1"
            >
              ↗
            </span>
          </Button>
        </div>
        <div className="mt-1 border-t border-white/10 pt-4">
          <p className="m-0 mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">More options</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Button
              className="min-h-16 rounded-lg border-white/10 bg-white/[0.03] px-2 py-2 text-sm text-slate-200 shadow-none hover:border-amber-300/40 hover:bg-white/[0.07] hover:text-white"
              onClick={onStartGame}
              variant="secondary"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="mx-auto mb-2 h-5 w-5 text-amber-300"
              >
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="5" />
                <circle cx="12" cy="12" r="1" fill="currentColor" />
              </svg>
              Start Training Run
            </Button>
            <Button
              className="min-h-16 rounded-lg border-white/10 bg-white/[0.03] px-2 py-2 text-sm text-slate-200 shadow-none hover:border-amber-300/40 hover:bg-white/[0.07] hover:text-white"
              onClick={onMatchHistory}
              variant="secondary"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mx-auto mb-2 h-5 w-5 text-amber-300"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              Match History
            </Button>
            <Button
              className="min-h-16 rounded-lg border-white/10 bg-white/[0.03] px-2 py-2 text-sm text-slate-200 shadow-none hover:border-amber-300/40 hover:bg-white/[0.07] hover:text-white"
              onClick={onCreateMap}
              variant="secondary"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mx-auto mb-2 h-5 w-5 text-amber-300"
              >
                <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15" />
              </svg>
              Create Map
            </Button>
          </div>
        </div>
      </div>
    </MenuScreen>
  );
}
