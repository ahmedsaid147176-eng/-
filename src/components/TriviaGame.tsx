import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  SkipForward,
  Volume2,
  VolumeX,
  RotateCcw,
  ArrowLeft,
  Clock,
  Users,
  Sparkles,
  Trophy,
  Wifi,
  Home,
} from 'lucide-react';
import { TriviaQuestion } from '../types';
import { shuffleTriviaOptions } from '../data/triviaQuestions';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';

interface TriviaGameProps {
  questions: TriviaQuestion[];
  bestScore: number;
  onRecordAnswer: (isCorrect: boolean) => void;
  onFinishRound: (finalScore: number) => void;
  onPlayOnline: () => void;
  onBackHome: () => void;
}

interface TriviaPlayer {
  id: string;
  name: string;
  score: number;
  used5050: boolean;
  usedSkip: boolean;
}

type TriviaPhase = 'PLAYING' | 'SUMMARY';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildPreparedDeck(questions: TriviaQuestion[]): TriviaQuestion[] {
  return shuffleArray(questions).map(shuffleTriviaOptions);
}

function makePlayers(count: number, existing?: TriviaPlayer[]): TriviaPlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: existing?.[idx]?.id || `tp-${idx + 1}`,
    name: existing?.[idx]?.name || (count === 1 ? 'أنت' : `اللاعب ${idx + 1}`),
    score: 0,
    used5050: false,
    usedSkip: false,
  }));
}

export const TriviaGame: React.FC<TriviaGameProps> = ({
  questions,
  bestScore,
  onRecordAnswer,
  onFinishRound,
  onPlayOnline,
  onBackHome,
}) => {
  const [phase, setPhase] = useState<TriviaPhase>('PLAYING');
  const [playerCount, setPlayerCount] = useState<number>(1);
  const [players, setPlayers] = useState<TriviaPlayer[]>(() => makePlayers(1));
  const [activePlayerIdx, setActivePlayerIdx] = useState<number>(0);
  const [showPlayersEditor, setShowPlayersEditor] = useState<boolean>(false);

  const [useTimer, setUseTimer] = useState<boolean>(true);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  const [deck, setDeck] = useState<TriviaQuestion[]>(() => buildPreparedDeck(questions));
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [streak, setStreak] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [hiddenOptions, setHiddenOptions] = useState<number[]>([]);

  useEffect(() => {
    setDeck(buildPreparedDeck(questions));
    setCurrentIndex(0);
  }, [questions]);

  const currentQuestion = deck[currentIndex];
  const isAnswered = selectedOption !== null || timedOut;
  const activePlayer = players[activePlayerIdx] || players[0];

  useEffect(() => {
    if (phase !== 'PLAYING' || !useTimer || isAnswered || !currentQuestion) return;
    if (timeLeft <= 0) {
      setTimedOut(true);
      setStreak(0);
      soundFX.wrong();
      onRecordAnswer(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (timeLeft <= 5 && timeLeft > 1) {
        soundFX.tick();
      }
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [phase, useTimer, isAnswered, timeLeft, currentQuestion, onRecordAnswer]);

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
    setDeck(buildPreparedDeck(questions));
    setCurrentIndex(0);
    setSelectedOption(null);
    setTimedOut(false);
    setTimeLeft(20);
    setStreak(0);
    setCorrectCount(0);
    setHiddenOptions([]);
    setPhase('PLAYING');
  };

  const restartRound = () => {
    soundFX.click();
    setDeck(buildPreparedDeck(questions));
    setCurrentIndex(0);
    setSelectedOption(null);
    setTimedOut(false);
    setTimeLeft(20);
    setStreak(0);
    setCorrectCount(0);
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0, used5050: false, usedSkip: false })));
    setActivePlayerIdx(0);
    setHiddenOptions([]);
    setPhase('PLAYING');
  };

  const handleSelectOption = (idx: number) => {
    if (isAnswered || !currentQuestion || hiddenOptions.includes(idx)) return;
    setSelectedOption(idx);
    const isCorrect = idx === currentQuestion.correctIndex;
    onRecordAnswer(isCorrect);

    if (isCorrect) {
      soundFX.correct();
      const difficultyBonus =
        currentQuestion.difficulty === 'صعب' ? 15 : currentQuestion.difficulty === 'متوسط' ? 12 : 10;
      const timeBonus = useTimer ? Math.floor(timeLeft / 4) : 0;
      const earned = difficultyBonus + timeBonus + (playerCount === 1 ? streak * 2 : 0);

      setPlayers((prev) =>
        prev.map((p, i) => (i === activePlayerIdx ? { ...p, score: p.score + earned } : p))
      );
      setCorrectCount((prev) => prev + 1);
      setStreak((prev) => prev + 1);
    } else {
      soundFX.wrong();
      setStreak(0);
    }
  };

  const handleNextQuestion = () => {
    soundFX.click();
    if (currentIndex + 1 >= deck.length) {
      soundFX.win();
      const topScore = Math.max(...players.map((p) => p.score), 0);
      onFinishRound(topScore);
      setPhase('SUMMARY');
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setSelectedOption(null);
    setTimedOut(false);
    setTimeLeft(20);
    setHiddenOptions([]);
    if (playerCount > 1) {
      setActivePlayerIdx((prev) => (prev + 1) % playerCount);
    }
  };

  const use5050 = () => {
    if (!activePlayer || activePlayer.used5050 || isAnswered || !currentQuestion) return;
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== currentQuestion.correctIndex);
    const toHide = shuffleArray(wrongIndices).slice(0, 2);
    soundFX.click();
    setHiddenOptions(toHide);
    setPlayers((prev) =>
      prev.map((p, i) => (i === activePlayerIdx ? { ...p, used5050: true } : p))
    );
  };

  const useSkip = () => {
    if (!activePlayer || activePlayer.usedSkip || isAnswered) return;
    soundFX.click();
    setPlayers((prev) =>
      prev.map((p, i) => (i === activePlayerIdx ? { ...p, usedSkip: true } : p))
    );
    handleNextQuestion();
  };

  if (phase === 'SUMMARY') {
    const accuracy = deck.length > 0 ? Math.round((correctCount / deck.length) * 100) : 0;
    const sorted = [...players].sort((a, b) => b.score - a.score);
    const topPlayer = sorted[0];

    return (
      <div className="max-w-xl mx-auto">
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-6 sm:p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Trophy className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-700">انتهت الأسئلة ({deck.length})</p>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {playerCount > 1
                ? `الفائز: ${topPlayer.name} (${topPlayer.score} نقطة)`
                : 'عاش! نتيجة ممتازة'}
            </h2>
          </div>

          {playerCount > 1 ? (
            <div className="space-y-2 py-4 border-y border-slate-100 text-right">
              {sorted.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <span className="text-sm font-bold text-slate-900">
                    {idx + 1}. {p.name}
                  </span>
                  <span className="text-base font-extrabold text-emerald-700 tabular-nums">
                    {p.score}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 py-4 border-y border-slate-100">
              <div>
                <p className="text-xs text-slate-500">النقاط</p>
                <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                  {activePlayer.score}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">إجابات صحيحة</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                  {correctCount}/{deck.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">الدقة</p>
                <p className="text-2xl font-extrabold text-amber-600 tabular-nums mt-1">
                  {accuracy}%
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={restartRound}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-sm hover:bg-emerald-800 inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>لعب مرة أخرى</span>
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-100 text-slate-800 font-semibold text-sm hover:bg-slate-200 inline-flex items-center gap-1.5"
            >
              <Home className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Compact Header */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="العودة للرئيسية"
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPlayersEditor((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-emerald-700" />
            <span className="tabular-nums">عدد اللاعبين: {playerCount}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlayOnline}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>أونلاين</span>
          </button>

          <button
            type="button"
            onClick={() => setUseTimer((v) => !v)}
            title={useTimer ? 'إيقاف المؤقت' : 'تفعيل المؤقت'}
            className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold tabular-nums inline-flex items-center gap-1 ${
              useTimer
                ? timeLeft <= 5
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-slate-100 text-slate-800'
                : 'bg-slate-100 text-slate-400'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{useTimer ? `${timeLeft}ث` : 'مفتوح'}</span>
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

      {/* Exact Player Count Picker 1..10 & Names Editor */}
      {showPlayersEditor && (
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-extrabold text-slate-900">
              اختر عدد اللاعبين (من 1 إلى 10):
            </span>
            <button
              type="button"
              onClick={() => setShowPlayersEditor(false)}
              className="text-xs font-bold text-emerald-700"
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
                className={`min-h-[38px] rounded-xl text-xs font-extrabold tabular-nums transition-colors ${
                  playerCount === n
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          {playerCount > 1 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
              {players.map((p, idx) => (
                <input
                  key={p.id}
                  type="text"
                  value={p.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPlayers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                    );
                  }}
                  maxLength={14}
                  className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-emerald-700"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Multi-Player Turn & Score Strip */}
      {playerCount > 1 && (
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-md rounded-2xl p-3 flex flex-wrap items-center gap-2">
          {players.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePlayerIdx(idx)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                idx === activePlayerIdx
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {p.name}: <span className="text-emerald-700 font-extrabold">{p.score}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Question Card */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
          <span className="text-slate-500">
            سؤال {currentIndex + 1} من {deck.length} · المستوى: {currentQuestion.difficulty}
          </span>

          {playerCount > 1 ? (
            <span className="text-emerald-700 font-extrabold">
              الدور على: {activePlayer.name} ({activePlayer.score} نقطة)
            </span>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="text-emerald-700">النقاط: {activePlayer.score}</span>
              <span className="text-slate-400">
                الأعلى: {Math.max(bestScore, activePlayer.score)}
              </span>
            </div>
          )}
        </div>

        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
          {currentQuestion.question}
        </h2>

        {/* Lifelines */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={activePlayer.used5050 || isAnswered}
            onClick={use5050}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>حذف إجابتين</span>
          </button>
          <button
            type="button"
            disabled={activePlayer.usedSkip || isAnswered}
            onClick={useSkip}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <SkipForward className="w-3.5 h-3.5 text-slate-600" />
            <span>تخطي</span>
          </button>
          <button
            type="button"
            onClick={restartRound}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 mr-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة خلط</span>
          </button>
        </div>

        {/* Randomized Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {currentQuestion.options.map((opt, idx) => {
            const isHidden = hiddenOptions.includes(idx);
            const isCorrectOpt = idx === currentQuestion.correctIndex;
            const isSelected = selectedOption === idx;

            let btnStyle =
              'border-slate-200 bg-white text-slate-900 hover:border-emerald-600 hover:bg-emerald-50/40';
            if (isHidden) {
              btnStyle = 'border-slate-100 bg-slate-50 text-slate-300 opacity-40 cursor-not-allowed';
            } else if (isAnswered) {
              if (isCorrectOpt) {
                btnStyle = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold';
              } else if (isSelected) {
                btnStyle = 'border-rose-500 bg-rose-50 text-rose-950';
              } else {
                btnStyle = 'border-slate-200 bg-slate-50 text-slate-400';
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={isAnswered || isHidden}
                onClick={() => handleSelectOption(idx)}
                className={`min-h-[54px] p-3.5 sm:p-4 rounded-xl border text-right text-sm sm:text-base font-semibold transition-all flex items-center justify-between gap-3 ${btnStyle}`}
              >
                <span className="leading-snug">{opt}</span>
                {isAnswered && isCorrectOpt && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                )}
                {isAnswered && isSelected && !isCorrectOpt && (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Explanation & Next */}
        {isAnswered && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700 leading-relaxed">
              <p className="font-bold text-slate-900 mb-1">
                {timedOut
                  ? 'انتهى الوقت!'
                  : selectedOption === currentQuestion.correctIndex
                    ? 'إجابة صحيحة!'
                    : 'إجابة غير صحيحة'}
              </p>
              <p className="text-xs sm:text-sm">{currentQuestion.explanation}</p>
            </div>

            <button
              type="button"
              onClick={handleNextQuestion}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-emerald-700 text-white font-bold text-sm sm:text-base hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>
                {currentIndex + 1 >= deck.length ? 'عرض النتيجة النهائية' : 'السؤال التالي'}
              </span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
