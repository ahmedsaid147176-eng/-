import React, { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { AppContentPayload, AppStats, GameId } from './types';
import { TRIVIA_QUESTIONS } from './data/triviaQuestions';
import { FAMILY_QUESTIONS } from './data/familyQuestions';
import { EGYPTIAN_MOVIES } from './data/egyptianMovies';
import { HomeHub } from './components/HomeHub';
import { TriviaGame } from './components/TriviaGame';
import { FamilyGame } from './components/FamilyGame';
import { BusCompleteGame } from './components/BusCompleteGame';
import { EmojiMoviesGame } from './components/EmojiMoviesGame';
import { OnlineRoomView } from './components/OnlineRoomView';
import { AdminPanel } from './components/AdminPanel';
import { LudoGame } from './components/LudoGame';
import { DominoGame } from './components/DominoGame';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';

const STATS_STORAGE_KEY = 'elaab_app_stats_v1';
const FAMILY_BG_IMAGE = '/src/assets/images/family_game_hero_1796152249828.jpg';

const INITIAL_STATS: AppStats = {
  triviaBestScore: 0,
  triviaTotalAnswered: 0,
  triviaTotalCorrect: 0,
  familyCardsDrawn: 0,
  busRoundsPlayed: 0,
  moviesSolvedIds: [],
  ludoWins: 0,
  dominoWins: 0,
};

const DEFAULT_CONTENT: AppContentPayload = {
  trivia: TRIVIA_QUESTIONS,
  family: FAMILY_QUESTIONS,
  movies: EGYPTIAN_MOVIES,
  settings: {
    announcement: '',
    enabledGames: {
      trivia: true,
      family: true,
      bus: true,
      movies: true,
      ludo: true,
      domino: true,
    },
    backgroundMusic: {
      enabled: false,
      title: '',
      url: '',
      isUploadedFile: false,
      volume: 0.45,
    },
  },
};

export default function App() {
  const [initialRoomCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').replace(/\D/g, '').slice(0, 6);
  });

  const [initialAdminParam] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('admin') === '1';
  });

  const [activeGame, setActiveGame] = useState<GameId>(() =>
    initialRoomCode ? 'online' : initialAdminParam ? 'admin' : 'home'
  );
  const [content, setContent] = useState<AppContentPayload>(DEFAULT_CONTENT);
  const [bgFailed, setBgFailed] = useState(false);
  const [stats, setStats] = useState<AppStats>(() => {
    try {
      const saved = localStorage.getItem(STATS_STORAGE_KEY);
      return saved ? { ...INITIAL_STATS, ...JSON.parse(saved) } : INITIAL_STATS;
    } catch {
      return INITIAL_STATS;
    }
  });

  const fetchContent = useCallback(async () => {
    try {
      const res = await fetch('/api/content');
      if (res.ok) {
        const data = (await res.json()) as AppContentPayload;
        if (data && Array.isArray(data.trivia) && Array.isArray(data.family) && Array.isArray(data.movies)) {
          setContent(data);
        }
      }
    } catch {
      // Offline fallback uses DEFAULT_CONTENT seamlessly
    }
  }, []);

  useEffect(() => {
    fetchContent();
  }, [fetchContent]);

  useEffect(() => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  }, [stats]);

  const navigateTo = (game: GameId) => {
    setActiveGame(game);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRecordTriviaAnswer = (isCorrect: boolean) => {
    setStats((prev) => ({
      ...prev,
      triviaTotalAnswered: prev.triviaTotalAnswered + 1,
      triviaTotalCorrect: prev.triviaTotalCorrect + (isCorrect ? 1 : 0),
    }));
  };

  const handleFinishTriviaRound = (finalScore: number) => {
    setStats((prev) => ({
      ...prev,
      triviaBestScore: Math.max(prev.triviaBestScore, finalScore),
    }));
  };

  const handleFamilyCardDrawn = () => {
    setStats((prev) => ({
      ...prev,
      familyCardsDrawn: prev.familyCardsDrawn + 1,
    }));
  };

  const handleBusRoundCompleted = () => {
    setStats((prev) => ({
      ...prev,
      busRoundsPlayed: prev.busRoundsPlayed + 1,
    }));
  };

  const handleSolveMovie = (movieId: string) => {
    setStats((prev) => {
      if (prev.moviesSolvedIds.includes(movieId)) return prev;
      return {
        ...prev,
        moviesSolvedIds: [...prev.moviesSolvedIds, movieId],
      };
    });
  };

  const handleLudoWin = () => {
    setStats((prev) => ({
      ...prev,
      ludoWins: prev.ludoWins + 1,
    }));
  };

  const handleDominoWin = () => {
    setStats((prev) => ({
      ...prev,
      dominoWins: prev.dominoWins + 1,
    }));
  };

  const isHome = activeGame === 'home';

  return (
    <div className="relative min-h-screen flex flex-col text-slate-900">
      {/* Shared Soft Family Photo Background Across All Pages & Games */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {!bgFailed ? (
          <img
            src={FAMILY_BG_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-slate-900 to-indigo-950" />
        )}
        <div
          className={`absolute inset-0 backdrop-blur-[2px] transition-colors duration-300 ${
            isHome ? 'bg-slate-950/60' : 'bg-slate-950/40'
          }`}
        />
      </div>

      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950/45 backdrop-blur-md border-b border-white/15 text-white">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0"
          >
            <svg
              className="w-7 h-7 shrink-0"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="14" fill="#047857" />
              <rect
                x="18"
                y="18"
                width="28"
                height="28"
                rx="6"
                stroke="#FBBF24"
                strokeWidth="3"
              />
              <circle cx="32" cy="29" r="5" fill="#FFFFFF" />
              <path
                d="M23 41 C23 35 41 35 41 41"
                stroke="#FBBF24"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </svg>
            <span>العب مع عيلتك</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <BackgroundMusicPlayer music={content.settings.backgroundMusic} />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              aria-label="دخول المالك للإدارة"
              title="إدارة المالك"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          isHome
            ? 'relative z-10 flex-1 w-full flex flex-col'
            : 'relative z-10 flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6'
        }
      >
        {isHome && (
          <HomeHub
            settings={content.settings}
            totalTriviaCount={content.trivia.length}
            totalFamilyCount={content.family.length}
            totalMoviesCount={content.movies.length}
            onSelectGame={navigateTo}
          />
        )}

        {(activeGame === 'trivia' ||
          activeGame === 'family' ||
          activeGame === 'bus' ||
          activeGame === 'movies' ||
          activeGame === 'ludo' ||
          activeGame === 'domino') &&
        !content.settings.enabledGames[activeGame] ? (
          <div className="max-w-lg mx-auto bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-extrabold text-slate-900">
              هذه اللعبة متوقفة مؤقتاً من الإدارة
            </h1>
            <p className="text-sm text-slate-600">
              يمكنك اختيار لعبة أخرى من الصفحة الرئيسية أو إنشاء غرفة أونلاين للألعاب المتاحة.
            </p>
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
            >
              العودة للرئيسية
            </button>
          </div>
        ) : (
          <>
            {activeGame === 'trivia' && (
              <TriviaGame
                questions={content.trivia}
                bestScore={stats.triviaBestScore}
                onRecordAnswer={handleRecordTriviaAnswer}
                onFinishRound={handleFinishTriviaRound}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeGame === 'family' && (
              <FamilyGame
                questions={content.family}
                onCardDrawn={handleFamilyCardDrawn}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeGame === 'bus' && (
              <BusCompleteGame
                onRoundCompleted={handleBusRoundCompleted}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeGame === 'movies' && (
              <EmojiMoviesGame
                movies={content.movies}
                solvedIds={stats.moviesSolvedIds}
                onSolveMovie={handleSolveMovie}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeGame === 'ludo' && (
              <LudoGame
                onWin={handleLudoWin}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeGame === 'domino' && (
              <DominoGame
                onWin={handleDominoWin}
                onPlayOnline={() => navigateTo('online')}
                onBackHome={() => navigateTo('home')}
              />
            )}
          </>
        )}

        {activeGame === 'online' && (
          <OnlineRoomView
            initialRoomCode={initialRoomCode}
            settings={content.settings}
            onBackHome={() => navigateTo('home')}
          />
        )}

        {activeGame === 'admin' && (
          <AdminPanel
            content={content}
            onContentUpdated={fetchContent}
            onBackHome={() => navigateTo('home')}
          />
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
}
