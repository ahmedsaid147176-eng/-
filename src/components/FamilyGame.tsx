import React, { useEffect, useState } from 'react';
import {
  Shuffle,
  Users,
  Check,
  Copy,
  MessageCircle,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  Home,
} from 'lucide-react';
import { FamilyPlayer, FamilyQuestion } from '../types';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';

interface FamilyGameProps {
  questions: FamilyQuestion[];
  onCardDrawn: () => void;
  onPlayOnline: () => void;
  onBackHome: () => void;
}

const PLAYERS_KEY = 'elaab_family_players_v2';

const DEFAULT_NAMES = [
  'بابا',
  'ماما',
  'أحمد',
  'سارة',
  'يوسف',
  'ملك',
  'عمر',
  'نور',
  'كريم',
  'ليلى',
];

function buildPlayersList(count: number, prev?: FamilyPlayer[]): FamilyPlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: prev?.[idx]?.id || `p-${idx + 1}`,
    name: prev?.[idx]?.name || DEFAULT_NAMES[idx] || `لاعب ${idx + 1}`,
    score: prev?.[idx]?.score ?? 0,
  }));
}

export const FamilyGame: React.FC<FamilyGameProps> = ({
  questions,
  onCardDrawn,
  onPlayOnline,
  onBackHome,
}) => {
  const [players, setPlayers] = useState<FamilyPlayer[]>(() => {
    try {
      const saved = localStorage.getItem(PLAYERS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FamilyPlayer[];
        if (Array.isArray(parsed) && parsed.length >= 1) {
          return parsed.slice(0, 10);
        }
      }
    } catch {
      // ignore
    }
    return buildPlayersList(4);
  });

  const [editingNames, setEditingNames] = useState(false);
  const [activePlayerId, setActivePlayerId] = useState<string | null>(
    players[0]?.id ?? null
  );
  const [spinningPlayer, setSpinningPlayer] = useState(false);

  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [currentCard, setCurrentCard] = useState<FamilyQuestion>(
    () =>
      questions[0] || {
        id: 'fallback',
        question: 'نفسك تبقى إيه بعد سنة؟',
        followUp: 'احكيلنا السبب!',
      }
  );
  const [showFollowUp, setShowFollowUp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  useEffect(() => {
    localStorage.setItem(PLAYERS_KEY, JSON.stringify(players));
  }, [players]);

  const setExactPlayerCount = (count: number) => {
    const clamped = Math.max(1, Math.min(10, count));
    soundFX.click();
    setPlayers((prev) => {
      const next = buildPlayersList(clamped, prev);
      if (!next.some((p) => p.id === activePlayerId)) {
        setActivePlayerId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const drawCard = () => {
    if (questions.length === 0) return;

    let candidates = questions.filter((q) => !seenIds.includes(q.id) && q.id !== currentCard?.id);
    let nextSeen = [...seenIds];
    if (candidates.length === 0) {
      candidates = questions.filter((q) => q.id !== currentCard?.id);
      if (candidates.length === 0) candidates = questions;
      nextSeen = [];
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    soundFX.click();
    setCurrentCard(picked);
    setSeenIds([...nextSeen, picked.id]);
    setShowFollowUp(false);
    setCopied(false);
    onCardDrawn();
  };

  const spinRandomPlayer = () => {
    if (players.length === 0 || spinningPlayer) return;
    setSpinningPlayer(true);
    let ticks = 0;
    const totalTicks = 10;
    const interval = window.setInterval(() => {
      ticks++;
      const randomPlayer = players[Math.floor(Math.random() * players.length)];
      setActivePlayerId(randomPlayer.id);
      soundFX.spin();
      if (ticks >= totalTicks) {
        window.clearInterval(interval);
        setSpinningPlayer(false);
        soundFX.correct();
      }
    }, 85);
  };

  const awardPointToActive = () => {
    if (!activePlayerId) return;
    soundFX.correct();
    setPlayers((prev) =>
      prev.map((p) => (p.id === activePlayerId ? { ...p, score: p.score + 1 } : p))
    );
    const currentIdx = players.findIndex((p) => p.id === activePlayerId);
    if (players.length > 1 && currentIdx !== -1) {
      const nextIdx = (currentIdx + 1) % players.length;
      setActivePlayerId(players[nextIdx].id);
    }
    drawCard();
  };

  const handleCopyQuestion = () => {
    if (!currentCard) return;
    navigator.clipboard?.writeText(currentCard.question).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const activePlayer = players.find((p) => p.id === activePlayerId);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Compact Header Bar */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>الرئيسية</span>
          </button>
          <span className="text-xs sm:text-sm font-extrabold text-indigo-800 tabular-nums">
            العب مع عيلتك ({questions.length} سؤال)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlayOnline}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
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

      {/* Main Question Card */}
      <div className="rounded-2xl bg-indigo-950/95 backdrop-blur-md border border-indigo-800/60 shadow-2xl text-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200 tabular-nums">
          <span>من أصل {questions.length} سؤال</span>
          {activePlayer && (
            <span className="font-bold text-amber-300">الدور على: {activePlayer.name}</span>
          )}
        </div>

        <h2 className="text-2xl sm:text-3xl font-extrabold leading-relaxed text-balance">
          {currentCard.question}
        </h2>

        {showFollowUp && (
          <div className="pt-4 border-t border-indigo-800/80 text-sm sm:text-base text-indigo-100 leading-relaxed flex items-start gap-2.5">
            <MessageCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <span>{currentCard.followUp}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFollowUp((v) => !v)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-indigo-100 text-xs font-semibold"
            >
              {showFollowUp ? 'إخفاء المتابعة' : 'سؤال متابعة'}
            </button>
            <button
              type="button"
              onClick={handleCopyQuestion}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-indigo-100 text-xs font-semibold inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'تم' : 'نسخ'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={drawCard}
            className="flex-1 sm:flex-none min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2"
          >
            <Shuffle className="w-4 h-4" />
            <span>اسحب سؤال جديد</span>
          </button>
        </div>
      </div>

      {/* Family Players & Exact Count Selector (1 to 10) */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Users className="w-4 h-4 text-indigo-700" />
            <span className="tabular-nums">عدد اللاعبين ({players.length} من 10)</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={spinRandomPlayer}
              disabled={players.length === 0 || spinningPlayer}
              className="min-h-[36px] px-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{spinningPlayer ? 'جاري القرعة...' : 'قرعة الدور'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingNames((v) => !v)}
              className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
            >
              {editingNames ? 'حفظ الأسماء' : 'تعديل الأسماء'}
            </button>
          </div>
        </div>

        {/* Exact Count Selector 1..10 */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setExactPlayerCount(num)}
              className={`min-h-[36px] rounded-xl text-xs font-extrabold tabular-nums transition-colors ${
                players.length === num
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {num}
            </button>
          ))}
        </div>

        {editingNames ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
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
                maxLength={16}
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-indigo-700"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {players.map((player) => {
              const isActive = player.id === activePlayerId;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => setActivePlayerId(player.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? 'border-indigo-700 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <span>{player.name}</span>
                  <span className="text-indigo-700 tabular-nums">({player.score})</span>
                </button>
              );
            })}
          </div>
        )}

        {activePlayer && (
          <button
            type="button"
            onClick={awardPointToActive}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>سجّل نقطة لـ «{activePlayer.name}» واسحب التالي</span>
          </button>
        )}
      </div>
    </div>
  );
};
