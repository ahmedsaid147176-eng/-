import React, { useEffect, useMemo, useState } from 'react';
import {
  Film,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  RotateCcw,
  Volume2,
  VolumeX,
  SkipForward,
  Wifi,
  Home,
  Users,
} from 'lucide-react';
import { normalizeMovieTitle } from '../data/egyptianMovies';
import { EgyptianMovie } from '../types';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';

interface EmojiMoviesGameProps {
  movies: EgyptianMovie[];
  solvedIds: string[];
  onSolveMovie: (movieId: string) => void;
  onPlayOnline: () => void;
  onBackHome: () => void;
}

interface MoviePlayer {
  id: string;
  name: string;
  score: number;
}

type InputMode = 'choices' | 'typing';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makePlayers(count: number, prev?: MoviePlayer[]): MoviePlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: prev?.[idx]?.id || `mp-${idx + 1}`,
    name: prev?.[idx]?.name || (count === 1 ? 'أنت' : `اللاعب ${idx + 1}`),
    score: 0,
  }));
}

export const EmojiMoviesGame: React.FC<EmojiMoviesGameProps> = ({
  movies,
  solvedIds,
  onSolveMovie,
  onPlayOnline,
  onBackHome,
}) => {
  const [inputMode, setInputMode] = useState<InputMode>('choices');
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [playerCount, setPlayerCount] = useState<number>(1);
  const [players, setPlayers] = useState<MoviePlayer[]>(() => makePlayers(1));
  const [activePlayerIdx, setActivePlayerIdx] = useState<number>(0);
  const [showPlayersPicker, setShowPlayersPicker] = useState<boolean>(false);

  const [deck, setDeck] = useState<EgyptianMovie[]>(() => shuffle(movies));
  const [index, setIndex] = useState<number>(0);

  const [typedGuess, setTypedGuess] = useState<string>('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong'>('playing');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    setDeck(shuffle(movies));
    setIndex(0);
  }, [movies]);

  const currentMovie = deck[index];
  const activePlayer = players[activePlayerIdx] || players[0];

  const choices = useMemo(() => {
    if (!currentMovie) return [];
    return shuffle([currentMovie.title, ...currentMovie.distractors]);
  }, [currentMovie, index]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const applyPlayerCount = (count: number) => {
    const clamped = Math.max(1, Math.min(10, count));
    soundFX.click();
    setPlayerCount(clamped);
    setPlayers((prev) => makePlayers(clamped, prev));
    setActivePlayerIdx(0);
  };

  const resetDeck = () => {
    setDeck(shuffle(movies));
    setIndex(0);
    setTypedGuess('');
    setSelectedChoice(null);
    setStatus('playing');
    setHintLevel(0);
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
    setActivePlayerIdx(0);
    soundFX.click();
  };

  const handleCorrect = () => {
    soundFX.correct();
    setStatus('correct');
    const earned = Math.max(5, 15 - hintLevel * 3);
    setPlayers((prev) =>
      prev.map((p, i) => (i === activePlayerIdx ? { ...p, score: p.score + earned } : p))
    );
    onSolveMovie(currentMovie.id);
  };

  const handleSelectChoice = (choice: string) => {
    if (status !== 'playing' || !currentMovie) return;
    setSelectedChoice(choice);
    if (choice === currentMovie.title) {
      handleCorrect();
    } else {
      soundFX.wrong();
      setStatus('wrong');
    }
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'playing' || !currentMovie || !typedGuess.trim()) return;
    const guessNorm = normalizeMovieTitle(typedGuess);
    const targetNorm = normalizeMovieTitle(currentMovie.title);

    const targetWithoutAl = targetNorm.startsWith('ال') ? targetNorm.slice(2) : targetNorm;
    const guessWithoutAl = guessNorm.startsWith('ال') ? guessNorm.slice(2) : guessNorm;

    if (
      guessNorm === targetNorm ||
      guessWithoutAl === targetWithoutAl ||
      (guessNorm.length >= 4 && targetNorm.includes(guessNorm) && guessNorm.length >= targetNorm.length * 0.7)
    ) {
      handleCorrect();
    } else {
      soundFX.wrong();
      setStatus('wrong');
    }
  };

  const nextMovie = () => {
    soundFX.click();
    if (index + 1 >= deck.length) {
      setDeck(shuffle(movies));
      setIndex(0);
    } else {
      setIndex((prev) => prev + 1);
    }
    setTypedGuess('');
    setSelectedChoice(null);
    setStatus('playing');
    setHintLevel(0);
    if (playerCount > 1) {
      setActivePlayerIdx((prev) => (prev + 1) % playerCount);
    }
  };

  const revealHint = () => {
    if (hintLevel < 3) {
      soundFX.click();
      setHintLevel((prev) => (prev + 1) as 0 | 1 | 2 | 3);
    }
  };

  const revealAnswer = () => {
    soundFX.wrong();
    setStatus('wrong');
  };

  if (!currentMovie) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-4 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" />
              <span>الرئيسية</span>
            </button>
            <div>
              <h1 className="text-base sm:text-xl font-extrabold text-slate-900">
                اعرف الفيلم المصري
              </h1>
              <p className="text-[11px] text-rose-700 font-semibold tabular-nums">
                تم حل {solvedIds.length} من {movies.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlayersPicker((v) => !v)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 tabular-nums"
            >
              <Users className="w-3.5 h-3.5 text-rose-700" />
              <span>اللاعبون: {playerCount}</span>
            </button>
            <button
              type="button"
              onClick={onPlayOnline}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>أونلاين</span>
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'كتم الصوت' : 'تفعيل الصوت'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Exact 1..10 Player Picker */}
        {showPlayersPicker && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-900">
              <span>حدد عدد اللاعبين (من 1 إلى 10):</span>
              <button
                type="button"
                onClick={() => setShowPlayersPicker(false)}
                className="text-rose-700"
              >
                إغلاق
              </button>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => applyPlayerCount(n)}
                  className={`min-h-[36px] rounded-lg text-xs font-extrabold tabular-nums ${
                    playerCount === n
                      ? 'bg-rose-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            {playerCount > 1 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {players.map((p, i) => (
                  <input
                    key={p.id}
                    type="text"
                    value={p.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlayers((prev) =>
                        prev.map((item, idx) => (idx === i ? { ...item, name: val } : item))
                      );
                    }}
                    maxLength={14}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 outline-none focus:border-rose-700"
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Active Turn & Score Strip */}
        {playerCount > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {players.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePlayerIdx(idx)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums ${
                  idx === activePlayerIdx
                    ? 'border-rose-700 bg-rose-50 text-rose-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {p.name}: <span className="text-rose-700">{p.score}</span>
              </button>
            ))}
          </div>
        )}

        {/* Input Mode Switch */}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500 tabular-nums">
            فيلم {index + 1} من {deck.length}
            {playerCount > 1
              ? ` · الدور على ${activePlayer.name}`
              : ` · النقاط: ${activePlayer.score}`}
          </p>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setInputMode('choices')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'choices'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              اختيارات
            </button>
            <button
              type="button"
              onClick={() => setInputMode('typing')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'typing'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              كتابة الاسم
            </button>
          </div>
        </div>

        {/* Movie Scene & Emoji Stage */}
        <div className="rounded-2xl bg-slate-900 text-white p-5 sm:p-7 text-center space-y-4">
          {currentMovie.imageUrl && (
            <div className="w-full max-w-md mx-auto aspect-[16/9] rounded-xl overflow-hidden border border-white/15 bg-slate-800">
              <img
                src={currentMovie.imageUrl}
                alt="لقطة من الفيلم"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div
            className="text-4xl sm:text-5xl py-2 select-none tracking-widest leading-relaxed"
            aria-label="رموز الفيلم"
          >
            {currentMovie.emojis}
          </div>

          <p className="text-xs text-slate-300">
            {currentMovie.imageUrl
              ? 'خمن اسم الفيلم المصري من الصورة والإيموجي!'
              : 'ما هو اسم هذا الفيلم المصري؟'}
          </p>
        </div>

        {/* Progressive Hints */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={revealHint}
              disabled={hintLevel >= 3 || status !== 'playing'}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-45 inline-flex items-center gap-2 transition-colors"
            >
              <Lightbulb className="w-4 h-4 text-amber-600" />
              <span>
                {hintLevel === 0
                  ? 'تلميح القصة'
                  : hintLevel === 1
                    ? 'تلميح الأبطال والسنة'
                    : hintLevel === 2
                      ? 'كشف أول حرفين'
                      : 'تم عرض كل التلميحات'}
              </span>
            </button>

            {status === 'playing' && (
              <button
                type="button"
                onClick={revealAnswer}
                className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>اكشف الإجابة</span>
              </button>
            )}
          </div>

          {hintLevel >= 1 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-950 space-y-1.5">
              <p>
                <strong>القصة:</strong> {currentMovie.hint}
              </p>
              {hintLevel >= 2 && (
                <p>
                  <strong>الأبطال ({currentMovie.year}):</strong> {currentMovie.actors}
                </p>
              )}
              {hintLevel >= 3 && (
                <p>
                  <strong>بداية الاسم:</strong> «{currentMovie.title.slice(0, 3)}...»
                </p>
              )}
            </div>
          )}
        </div>

        {/* Answer Input Area */}
        {inputMode === 'choices' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {choices.map((choice) => {
              const isCorrect = choice === currentMovie.title;
              const isChosen = selectedChoice === choice;
              let btnClass =
                'border-slate-200 bg-white text-slate-900 hover:border-rose-600 hover:bg-rose-50/40';
              if (status !== 'playing') {
                if (isCorrect) {
                  btnClass = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold';
                } else if (isChosen) {
                  btnClass = 'border-rose-500 bg-rose-50 text-rose-950';
                } else {
                  btnClass = 'border-slate-200 bg-slate-50 text-slate-400';
                }
              }

              return (
                <button
                  key={choice}
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={() => handleSelectChoice(choice)}
                  className={`min-h-[56px] p-4 rounded-xl border text-right text-sm sm:text-base font-semibold transition-all flex items-center justify-between gap-2 ${btnClass}`}
                >
                  <span>{choice}</span>
                  {status !== 'playing' && isCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  )}
                  {status !== 'playing' && isChosen && !isCorrect && (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleTypingSubmit} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={typedGuess}
              onChange={(e) => setTypedGuess(e.target.value)}
              disabled={status !== 'playing'}
              placeholder="اكتب اسم الفيلم المصري هنا..."
              className="flex-1 min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-base font-medium focus:bg-white focus:border-rose-700 outline-none"
            />
            <button
              type="submit"
              disabled={status !== 'playing' || !typedGuess.trim()}
              className="min-h-[50px] px-7 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-45 text-white font-bold text-sm transition-colors"
            >
              تحقق
            </button>
          </form>
        )}

        {/* Result & Next */}
        {status !== 'playing' && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div
              className={`rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                status === 'correct'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border border-rose-200 text-rose-950'
              }`}
            >
              <div className="space-y-1">
                <p className="font-extrabold text-base flex items-center gap-2">
                  <Film className="w-4 h-4 shrink-0" />
                  <span>
                    {status === 'correct' ? 'برافو! الفيلم هو: ' : 'الإجابة الصحيحة هي: '}
                    {currentMovie.title} ({currentMovie.year})
                  </span>
                </p>
                <p className="text-xs sm:text-sm opacity-90">{currentMovie.actors}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={resetDeck}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-200 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة خلط الأفلام</span>
              </button>
              <button
                type="button"
                onClick={nextMovie}
                className="min-h-[48px] px-7 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors"
              >
                <span>الفيلم التالي</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
