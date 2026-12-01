import React, { useEffect, useState } from 'react';
import {
  RotateCw,
  Clock,
  CheckCircle2,
  XCircle,
  Users,
  Smartphone,
  UserPlus,
  Trash2,
  Volume2,
  VolumeX,
  OctagonAlert,
  RotateCcw,
  Wifi,
  Home,
} from 'lucide-react';
import {
  ARABIC_LETTERS,
  BUS_CATEGORIES,
  BUS_EXAMPLES,
  validateBusAnswer,
} from '../data/busCompleteData';
import { BusCategory, FamilyPlayer } from '../types';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';

interface BusCompleteGameProps {
  onRoundCompleted: () => void;
  onPlayOnline?: () => void;
  onBackHome: () => void;
}

type BusMode = 'solo' | 'group';
type BusPhase = 'READY' | 'PLAYING' | 'REVIEW';

export const BusCompleteGame: React.FC<BusCompleteGameProps> = ({
  onRoundCompleted,
  onPlayOnline,
  onBackHome,
}) => {
  const [mode, setMode] = useState<BusMode>('solo');
  const [phase, setPhase] = useState<BusPhase>('READY');
  const [duration, setDuration] = useState<number>(90);
  const [timeLeft, setTimeLeft] = useState<number>(90);

  const [enabledKeys, setEnabledKeys] = useState<BusCategory['key'][]>(
    BUS_CATEGORIES.filter((c) => c.defaultEnabled).map((c) => c.key)
  );
  const [usedLetters, setUsedLetters] = useState<string[]>([]);
  const [currentLetter, setCurrentLetter] = useState<string>('أ');
  const [spinning, setSpinning] = useState<boolean>(false);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [results, setResults] = useState<
    Record<string, { valid: boolean; points: number; note: string }>
  >({});
  const [roundScore, setRoundScore] = useState<number>(0);
  const [totalSoloScore, setTotalSoloScore] = useState<number>(0);

  // Group Mode State
  const [groupPlayers, setGroupPlayers] = useState<FamilyPlayer[]>([
    { id: 'bp-1', name: 'اللاعب 1', score: 0 },
    { id: 'bp-2', name: 'اللاعب 2', score: 0 },
  ]);
  const [newPlayer, setNewPlayer] = useState('');
  const [groupRoundPoints, setGroupRoundPoints] = useState<Record<string, Record<string, number>>>(
    {}
  );
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const activeCategories = BUS_CATEGORIES.filter((c) => enabledKeys.includes(c.key));

  useEffect(() => {
    if (phase !== 'PLAYING' || duration === 0) return;
    if (timeLeft <= 0) {
      finishBusRound();
      return;
    }
    const timer = window.setTimeout(() => {
      if (timeLeft <= 5 && timeLeft > 1) soundFX.tick();
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft, duration]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const toggleCategory = (key: BusCategory['key']) => {
    setEnabledKeys((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 3) return prev; // Keep at least 3 categories
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const spinAndStart = () => {
    if (spinning) return;
    setSpinning(true);
    let available = ARABIC_LETTERS.filter((l) => !usedLetters.includes(l));
    if (available.length === 0) {
      available = ARABIC_LETTERS;
      setUsedLetters([]);
    }

    let steps = 0;
    const interval = window.setInterval(() => {
      steps++;
      const preview = ARABIC_LETTERS[Math.floor(Math.random() * ARABIC_LETTERS.length)];
      setCurrentLetter(preview);
      soundFX.spin();
      if (steps >= 12) {
        window.clearInterval(interval);
        const finalLetter = available[Math.floor(Math.random() * available.length)];
        setCurrentLetter(finalLetter);
        setUsedLetters((prev) => [...prev, finalLetter]);
        setSpinning(false);
        setAnswers({});
        setResults({});
        setGroupRoundPoints({});
        setTimeLeft(duration);
        setPhase('PLAYING');
        soundFX.correct();
      }
    }, 75);
  };

  const finishBusRound = () => {
    soundFX.win();
    if (mode === 'solo') {
      const evaluated: Record<string, { valid: boolean; points: number; note: string }> = {};
      let sum = 0;
      for (const cat of activeCategories) {
        const res = validateBusAnswer(answers[cat.key] || '', currentLetter, cat.key);
        evaluated[cat.key] = res;
        sum += res.points;
      }
      setResults(evaluated);
      setRoundScore(sum);
      setTotalSoloScore((prev) => prev + sum);
    }
    onRoundCompleted();
    setPhase('REVIEW');
  };

  const setCategoryPointsForPlayer = (playerId: string, catKey: string, pts: number) => {
    soundFX.click();
    setGroupRoundPoints((prev) => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || {}),
        [catKey]: pts,
      },
    }));
  };

  const applyGroupRoundScores = () => {
    soundFX.win();
    setGroupPlayers((prev) =>
      prev.map((player) => {
        const pMap = groupRoundPoints[player.id] || {};
        const roundTotal = activeCategories.reduce((acc, c) => acc + (pMap[c.key] || 0), 0);
        return { ...player, score: player.score + roundTotal };
      })
    );
    setPhase('READY');
  };

  const addGroupPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlayer.trim();
    if (!name) return;
    setGroupPlayers((prev) => [...prev, { id: `bp-${Date.now()}`, name, score: 0 }]);
    setNewPlayer('');
  };

  const removeGroupPlayer = (id: string) => {
    setGroupPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-4 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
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
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900">
                أتوبيس كومبليت
              </h1>
              <p className="text-[11px] text-amber-700 font-semibold">28 حرف عربي</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'solo' && (
              <span className="text-xs sm:text-sm font-extrabold text-amber-700 tabular-nums px-1.5">
                مجموعك: {totalSoloScore}
              </span>
            )}
            {onPlayOnline && (
              <button
                type="button"
                onClick={onPlayOnline}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>أونلاين</span>
              </button>
            )}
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

        {/* Mode & Settings when READY */}
        {phase === 'READY' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('solo')}
                className={`min-h-[60px] p-4 rounded-xl border text-right flex items-center gap-3 transition-colors ${
                  mode === 'solo'
                    ? 'border-amber-600 bg-amber-50/70 text-slate-900'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="font-bold text-sm">لعب سريع على الشاشة</p>
                  <p className="text-xs text-slate-500">اكتب إجاباتك بسرعة والتطبيق يصحح ويجمع النقاط</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setMode('group')}
                className={`min-h-[60px] p-4 rounded-xl border text-right flex items-center gap-3 transition-colors ${
                  mode === 'group'
                    ? 'border-amber-600 bg-amber-50/70 text-slate-900'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Users className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="font-bold text-sm">حكم ومؤقت لقعدة العيلة (ورقة وقلم)</p>
                  <p className="text-xs text-slate-500">عجلة الحروف + مؤقت + جدول جمع نقاط كل اللاعبين</p>
                </div>
              </button>
            </div>

            {/* Categories selector */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-slate-900">
                الخانـات المطلوبة (اختار على الأقل 3)
              </label>
              <div className="flex flex-wrap gap-2">
                {BUS_CATEGORIES.map((cat) => {
                  const active = enabledKeys.includes(cat.key);
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => toggleCategory(cat.key)}
                      className={`min-h-[42px] px-4 py-2 rounded-xl border text-sm font-semibold transition-colors ${
                        active
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timer */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-slate-900">وقت الجولة</label>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl max-w-md">
                {[
                  { label: '60 ث', val: 60 },
                  { label: '90 ث', val: 90 },
                  { label: '120 ث', val: 120 },
                  { label: 'مفتوح', val: 0 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDuration(opt.val)}
                    className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                      duration === opt.val
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Group Players Setup (2 to 10 exact) */}
            {mode === 'group' && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    حدد عدد اللاعبين (من 2 إلى 10):
                  </p>
                  <span className="text-xs font-extrabold text-amber-700 tabular-nums">
                    {groupPlayers.length} لاعبين
                  </span>
                </div>

                <div className="grid grid-cols-9 gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        soundFX.click();
                        setGroupPlayers((prev) =>
                          Array.from({ length: num }, (_, i) => ({
                            id: prev[i]?.id || `bp-${i + 1}`,
                            name: prev[i]?.name || `اللاعب ${i + 1}`,
                            score: prev[i]?.score ?? 0,
                          }))
                        );
                      }}
                      className={`min-h-[36px] rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                        groupPlayers.length === num
                          ? 'bg-amber-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                {groupPlayers.length < 10 && (
                  <form
                    onSubmit={(e) => {
                      if (groupPlayers.length >= 10) {
                        e.preventDefault();
                        return;
                      }
                      addGroupPlayer(e);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newPlayer}
                      onChange={(e) => setNewPlayer(e.target.value)}
                      placeholder="أو أضف اسم لاعب..."
                      maxLength={16}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-amber-600"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إضافة</span>
                    </button>
                  </form>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {groupPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className="bg-white border border-slate-200 rounded-xl p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGroupPlayers((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                            );
                          }}
                          maxLength={14}
                          className="w-full text-xs font-bold text-slate-900 bg-transparent outline-none border-b border-transparent focus:border-amber-600"
                        />
                        {groupPlayers.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeGroupPlayer(p.id)}
                            aria-label={`حذف ${p.name}`}
                            className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-amber-700 font-bold tabular-nums">
                        {p.score} نقطة
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Spin Wheel Centerpiece */}
            <div className="rounded-2xl bg-slate-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <div className="w-20 h-20 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center text-4xl font-extrabold shrink-0">
                  {currentLetter}
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-amber-300 font-semibold">
                    تم لعب {usedLetters.length} من 28 حرف
                  </p>
                  <h2 className="text-xl font-extrabold">جاهز تلف عجلة الحروف؟</h2>
                  <p className="text-xs text-slate-300">
                    أول ما يطلع الحرف هيبدأ العد التنازلي فوراً
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={spinAndStart}
                disabled={spinning}
                className="w-full sm:w-auto min-h-[52px] px-7 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base inline-flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                <RotateCw className={`w-5 h-5 ${spinning ? 'animate-spin' : ''}`} />
                <span>{spinning ? 'جاري الاختيار...' : 'لف الحرف وابدأ'}</span>
              </button>
            </div>
          </div>
        )}

        {/* PLAYING PHASE */}
        {phase === 'PLAYING' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center text-3xl font-extrabold">
                  {currentLetter}
                </div>
                <div>
                  <p className="text-xs text-slate-300">حرف الجولة الحالية</p>
                  <p className="text-lg font-extrabold">اكتب كلمات تبدأ بحرف ({currentLetter})</p>
                </div>
              </div>

              {duration > 0 && (
                <div
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-xl font-extrabold tabular-nums ${
                    timeLeft <= 10 ? 'bg-rose-600 text-white' : 'bg-slate-800 text-amber-400'
                  }`}
                >
                  <Clock className="w-5 h-5" />
                  <span>{timeLeft}ث</span>
                </div>
              )}
            </div>

            {mode === 'solo' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeCategories.map((cat) => (
                  <div key={cat.key} className="space-y-1.5">
                    <label
                      htmlFor={`bus-${cat.key}`}
                      className="block text-sm font-bold text-slate-900"
                    >
                      {cat.label}
                    </label>
                    <input
                      id={`bus-${cat.key}`}
                      type="text"
                      value={answers[cat.key] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [cat.key]: e.target.value }))
                      }
                      placeholder={`${cat.placeholder} بحرف ${currentLetter}`}
                      autoComplete="off"
                      className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-base font-medium focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
                <p className="text-lg font-extrabold text-slate-900">
                  كل العيلة تكتب على الورق بحرف ({currentLetter})!
                </p>
                <p className="text-sm text-slate-600">
                  الخانـات: {activeCategories.map((c) => c.label).join(' · ')}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPhase('READY')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200"
              >
                إلغاء الجولة
              </button>
              <button
                type="button"
                onClick={finishBusRound}
                className="flex-1 sm:flex-none min-h-[52px] px-8 py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-base font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <OctagonAlert className="w-5 h-5" />
                <span>أتوبيس كومبليت! (وقف الجولة)</span>
              </button>
            </div>
          </div>
        )}

        {/* REVIEW PHASE */}
        {phase === 'REVIEW' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
              <div>
                <p className="text-xs font-semibold text-amber-800">
                  انتهت جولة حرف ({currentLetter})
                </p>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {mode === 'solo'
                    ? `نتيجتك في الجولة: ${roundScore} من ${activeCategories.length * 10}`
                    : 'احسب نقاط العيلة في هذه الجولة'}
                </h2>
              </div>
              {mode === 'solo' && (
                <button
                  type="button"
                  onClick={spinAndStart}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>حرف جديد</span>
                </button>
              )}
            </div>

            {mode === 'solo' ? (
              <div className="space-y-3">
                {activeCategories.map((cat) => {
                  const res = results[cat.key];
                  const userVal = answers[cat.key]?.trim();
                  const examples = BUS_EXAMPLES[currentLetter]?.[cat.key] || [];
                  return (
                    <div
                      key={cat.key}
                      className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{cat.label}:</span>
                          <span className="text-sm font-semibold text-slate-800">
                            {userVal || '— فارغ —'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          أمثلة مقترحة: {examples.slice(0, 4).join('، ') || '—'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {res?.valid ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>+{res.points} ({res.note})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600">
                            <XCircle className="w-4 h-4" />
                            <span>0 ({res?.note || 'غير محسوب'})</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                {groupPlayers.map((player) => {
                  const pMap = groupRoundPoints[player.id] || {};
                  const roundSum = activeCategories.reduce(
                    (acc, c) => acc + (pMap[c.key] || 0),
                    0
                  );
                  return (
                    <div
                      key={player.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-slate-900">{player.name}</span>
                        <span className="text-sm font-bold text-amber-700 tabular-nums">
                          نقاط الجولة: {roundSum} (الإجمالي قبل: {player.score})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeCategories.map((cat) => {
                          const currentPts = pMap[cat.key] ?? -1;
                          return (
                            <div
                              key={cat.key}
                              className="bg-white rounded-lg p-2.5 border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <span className="text-xs font-bold text-slate-800">{cat.label}</span>
                              <div className="flex items-center gap-1">
                                {[10, 5, 0].map((pts) => (
                                  <button
                                    key={pts}
                                    type="button"
                                    onClick={() =>
                                      setCategoryPointsForPlayer(player.id, cat.key, pts)
                                    }
                                    className={`min-h-[34px] min-w-[38px] px-2 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                                      currentPts === pts
                                        ? pts === 10
                                          ? 'bg-emerald-700 text-white'
                                          : pts === 5
                                            ? 'bg-amber-500 text-slate-950'
                                            : 'bg-rose-600 text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    {pts}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Suggested answers reference for the family */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                  <p className="text-xs font-bold text-slate-900">
                    دليل أمثلة مساعدة لحرف ({currentLetter}) لتسهيل التحكيم:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                    {activeCategories.map((cat) => (
                      <div key={cat.key}>
                        <strong className="text-slate-900">{cat.label}:</strong>{' '}
                        {(BUS_EXAMPLES[currentLetter]?.[cat.key] || []).slice(0, 4).join('، ')}
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={applyGroupRoundScores}
                  className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-sm transition-colors"
                >
                  اعتماد النقاط والعودة للجولة التالية
                </button>
              </div>
            )}

            {mode === 'solo' && (
              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPhase('READY')}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200"
                >
                  تغيير الإعدادات
                </button>
                <button
                  type="button"
                  onClick={spinAndStart}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold"
                >
                  الجولة التالية بحرف جديد
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
