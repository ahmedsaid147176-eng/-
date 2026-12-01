import React, { useEffect, useRef, useState } from 'react';
import {
  Wifi,
  Copy,
  Check,
  Users,
  Play,
  RotateCcw,
  LogOut,
  Share2,
  Brain,
  Sparkles,
  Film,
  CheckCircle2,
  XCircle,
  Clock,
  OctagonAlert,
  Heart,
  Shuffle,
  Eye,
  Dices,
  LayoutGrid,
  Trophy,
  Star,
} from 'lucide-react';
import {
  AppSettings,
  DominoTile,
  DominoVariant,
  OnlineRoomState,
  PlayableGameId,
} from '../types';
import { soundFX } from '../utils/sound';
import {
  LUDO_HOUSE_META,
  getLegalLudoMoves,
} from '../utils/ludoEngine';
import {
  DOMINO_VARIANT_META,
  getPlayableSides,
} from '../utils/dominoEngine';
import { LudoBoardCanvas, useOnlineSteppedLudoTokens } from './LudoGame';
import { DominoBoardTable } from './DominoGame';

interface OnlineRoomViewProps {
  initialRoomCode?: string;
  settings: AppSettings;
  onBackHome: () => void;
}

const GAME_OPTIONS: { id: PlayableGameId; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'ludo', label: 'لودو الأصلية', icon: Dices },
  { id: 'domino', label: 'الدومينو', icon: LayoutGrid },
  { id: 'family', label: 'العب مع عيلتك', icon: Users },
  { id: 'trivia', label: 'معلومات عامة', icon: Brain },
  { id: 'bus', label: 'أتوبيس كومبليت', icon: Sparkles },
  { id: 'movies', label: 'أفلام بالإيموجي', icon: Film },
];

export const OnlineRoomView: React.FC<OnlineRoomViewProps> = ({
  initialRoomCode = '',
  settings,
  onBackHome,
}) => {
  const [modeTab, setModeTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState('');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [selectedStartGame, setSelectedStartGame] = useState<PlayableGameId>(
    () => GAME_OPTIONS.find((g) => settings.enabledGames[g.id])?.id || 'family'
  );
  const [maxPlayers, setMaxPlayers] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!settings.enabledGames[selectedStartGame]) {
      const firstEnabled = GAME_OPTIONS.find((g) => settings.enabledGames[g.id]);
      if (firstEnabled) setSelectedStartGame(firstEnabled.id);
    }
  }, [settings.enabledGames, selectedStartGame]);

  // Active Room State
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<OnlineRoomState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  // Share copy feedback
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Bus inputs & timer
  const [busInputs, setBusInputs] = useState<Record<string, string>>({});
  const [busTimeLeft, setBusTimeLeft] = useState<number>(90);

  // Movies input
  const [movieTyped, setMovieTyped] = useState('');

  // Ludo & Domino client interactive state
  const [onlineDiceRolling, setOnlineDiceRolling] = useState(false);
  const [selectedDominoTileId, setSelectedDominoTileId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const rollTimeoutRef = useRef<number | null>(null);

  const onlineLudoStepped = useOnlineSteppedLudoTokens(
    roomState?.phase !== 'LOBBY' && roomState?.game === 'ludo'
      ? roomState.ludoState
      : undefined
  );

  // Connect WebSocket when roomCode & myPlayerId are set
  useEffect(() => {
    if (!roomCode || !myPlayerId) return;

    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            code: roomCode,
            playerId: myPlayerId,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'room:state' && data.state) {
            setRoomState((prev) => {
              const next: OnlineRoomState = data.state;
              if (prev && next.roundIndex !== prev.roundIndex) {
                setBusInputs({});
                setMovieTyped('');
              }
              return next;
            });
          } else if (data.type === 'room:error') {
            setErrorMsg(data.message || 'حدث خطأ في الغرفة');
          } else if (data.type === 'room:closed') {
            setErrorMsg(data.message || 'تم إغلاق الغرفة');
            setRoomCode(null);
            setRoomState(null);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!unmounted && roomCode) {
          reconnectTimerRef.current = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (rollTimeoutRef.current) clearTimeout(rollTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomCode, myPlayerId]);

  useEffect(() => {
    setSelectedDominoTileId(null);
  }, [roomState?.dominoState?.turnIndex, roomState?.dominoState?.chain.length, roomState?.roundIndex]);

  // Countdown tick for online Bus Complete
  useEffect(() => {
    if (
      !roomState ||
      roomState.game !== 'bus' ||
      roomState.phase !== 'PLAYING' ||
      !roomState.busEndTime
    ) {
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(0, Math.ceil((roomState.busEndTime! - Date.now()) / 1000));
      setBusTimeLeft(diff);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 500);
    return () => window.clearInterval(id);
  }, [roomState]);

  const sendEvent = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setErrorMsg('اكتب اسمك الأول عشان نعمل الغرفة');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostName: playerName.trim(),
          game: selectedStartGame,
          maxPlayers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إنشاء الغرفة');
        return;
      }
      soundFX.correct();
      setRoomCode(data.code);
      setMyPlayerId(data.playerId);
      setRoomState(data.state);
    } catch {
      setErrorMsg('تعذر الاتصال بالسيرفر');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.trim();
    if (!playerName.trim() || !cleanCode) {
      setErrorMsg('اكتب اسمك وكود الغرفة المكون من 5 أرقام');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: playerName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'كود الغرفة غير صحيح');
        return;
      }
      soundFX.correct();
      setRoomCode(data.code);
      setMyPlayerId(data.playerId);
      setRoomState(data.state);
    } catch {
      setErrorMsg('تعذر الاتصال بالسيرفر');
    } finally {
      setLoading(false);
    }
  };

  const leaveRoom = () => {
    if (wsRef.current) wsRef.current.close();
    setRoomCode(null);
    setMyPlayerId(null);
    setRoomState(null);
    setBusInputs({});
    setMovieTyped('');
  };

  const copyRoomCode = () => {
    if (!roomState) return;
    navigator.clipboard?.writeText(roomState.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyRoomLink = () => {
    if (!roomState) return;
    const shareUrl = `${window.location.origin}/?room=${roomState.code}`;
    if (navigator.share) {
      navigator
        .share({
          title: 'العب مع عيلتك أونلاين',
          text: `انضم لغرفتي في لعبة العب مع عيلتك! كود الغرفة: ${roomState.code}`,
          url: shareUrl,
        })
        .catch(() => {});
    } else {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  // Entry Screen (Create or Join)
  if (!roomCode || !roomState) {
    return (
      <div className="max-w-xl mx-auto">
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-medium text-emerald-700">
                لعب جماعي مباشر عبر الإنترنت · كل واحد من موبايله
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                غرف اللعب أونلاين
              </h1>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[40px] px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold"
            >
              الرئيسية
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setModeTab('create');
                setErrorMsg('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                modeTab === 'create'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              إنشاء غرفة جديدة
            </button>
            <button
              type="button"
              onClick={() => {
                setModeTab('join');
                setErrorMsg('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                modeTab === 'join'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              انضمام بكود الغرفة
            </button>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
              {errorMsg}
            </div>
          )}

          {modeTab === 'create' ? (
            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-slate-900">اسمك</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="مثال: أحمد، ماما، سارة..."
                  maxLength={24}
                  required
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-base focus:bg-white focus:border-emerald-700 outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-900">
                  عدد اللاعبين المسموح في الغرفة (حتى 10 لاعبين)
                </label>
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxPlayers(num)}
                      className={`min-h-[40px] rounded-xl font-extrabold text-sm tabular-nums border transition-colors ${
                        maxPlayers === num
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-900">
                  اختر اللعبة الافتتاحية (تقدر تغيرها جوه الغرفة)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {GAME_OPTIONS.filter((g) => settings.enabledGames[g.id]).map((g) => {
                    const Icon = g.icon;
                    const active = selectedStartGame === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedStartGame(g.id)}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-right flex items-center gap-2 transition-colors ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-bold truncate">{g.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold text-base transition-colors"
              >
                {loading ? 'جاري إنشاء الغرفة...' : 'إنشاء غرفة والحصول على الكود'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinRoom} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-slate-900">اسمك</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="اكتب اسمك عشان يظهر لأصحابك..."
                  maxLength={24}
                  required
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-base focus:bg-white focus:border-emerald-700 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-slate-900">كود الغرفة</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="مثال: 48291"
                  required
                  className="w-full min-h-[52px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-center font-mono text-2xl font-extrabold tracking-widest focus:bg-white focus:border-emerald-700 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold text-base transition-colors"
              >
                {loading ? 'جاري الدخول...' : 'دخول الغرفة الآن'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Active Room View
  const isHost = roomState.hostId === myPlayerId;
  const sortedPlayers = [...roomState.players].sort((a, b) => b.score - a.score);
  const currentBusCats = roomState.busCategories || [];

  const handleBusInputChange = (key: string, value: string) => {
    const next = { ...busInputs, [key]: value };
    setBusInputs(next);
    sendEvent({ type: 'bus:draft', answers: next });
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Live Arena */}
      <div className="lg:col-span-8 space-y-5">
        {/* Room Header + Share Bar */}
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 rounded-xl bg-slate-900 text-white text-center">
                <p className="text-[10px] text-slate-300">كود الغرفة</p>
                <p className="font-mono text-xl font-extrabold tracking-wider tabular-nums">
                  {roomState.code}
                </p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <Wifi className="w-3.5 h-3.5" />
                  <span>{wsConnected ? 'متصل مباشرة' : 'جاري إعادة الاتصال...'}</span>
                </div>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {isHost ? 'أنت مدير الغرفة (Host)' : 'أنت مشارك في الغرفة'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyRoomCode}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'تم نسخ الكود' : 'نسخ الكود'}</span>
              </button>
              <button
                type="button"
                onClick={copyRoomLink}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'تم نسخ الرابط' : 'ابعت رابط الدعوة'}</span>
              </button>
              <button
                type="button"
                onClick={leaveRoom}
                className="min-h-[40px] px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            </div>
          </div>

          {/* Host Game Switcher */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              {GAME_OPTIONS.filter((g) => settings.enabledGames[g.id]).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => sendEvent({ type: 'game:select', game: g.id })}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    roomState.game === g.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 disabled:opacity-60'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {isHost && (
              <button
                type="button"
                onClick={() => sendEvent({ type: 'round:start' })}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
              >
                <Play className="w-4 h-4" />
                <span>
                  {roomState.phase === 'LOBBY' ? 'ابدأ اللعب الآن' : 'الجولة / السؤال التالي'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* LOBBY WAITING SCREEN */}
        {roomState.phase === 'LOBBY' && (
          <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-8 text-center space-y-4">
            <Users className="w-12 h-12 text-emerald-700 mx-auto" />
            <h2 className="text-2xl font-extrabold text-slate-900">
              في انتظار بداية الجولة...
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              ابعت كود الغرفة <strong className="font-mono text-slate-900">{roomState.code}</strong> أو رابط الدعوة لأهلك وأصحابك.
              {isHost
                ? ' لما الكل يدخل اضغط «ابدأ اللعب الآن» من الأعلى.'
                : ' سينطلق اللعب فور ضغط مدير الغرفة على زر البداية.'}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={() => sendEvent({ type: 'round:start' })}
                className="min-h-[48px] px-8 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-base inline-flex items-center gap-2"
              >
                <Play className="w-5 h-5" />
                <span>ابدأ الجولة الأولى الآن</span>
              </button>
            )}
          </div>
        )}

        {/* ONLINE TRIVIA */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'trivia' && roomState.triviaQuestion && (
          <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>معلومات عامة أونلاين · جولة {roomState.roundIndex}</span>
              <span>المستوى: {roomState.triviaQuestion.difficulty}</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              {roomState.triviaQuestion.question}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roomState.triviaQuestion.options.map((opt, idx) => {
                const myAns = myPlayerId ? roomState.triviaAnswers?.[myPlayerId] : undefined;
                const revealed = roomState.triviaRevealed;
                const isCorrect = idx === roomState.triviaQuestion!.correctIndex;
                const isMyChoice = myAns?.optionIndex === idx;

                let cls = 'border-slate-200 bg-white text-slate-900 hover:border-emerald-700';
                if (revealed) {
                  if (isCorrect) cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold';
                  else if (isMyChoice) cls = 'border-rose-500 bg-rose-50 text-rose-950';
                  else cls = 'border-slate-200 bg-slate-50 text-slate-400';
                } else if (isMyChoice) {
                  cls = 'border-indigo-700 bg-indigo-50 text-indigo-950 font-bold';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(myAns) || Boolean(revealed)}
                    onClick={() => {
                      soundFX.click();
                      sendEvent({ type: 'trivia:answer', optionIndex: idx });
                    }}
                    className={`min-h-[56px] p-4 rounded-xl border text-right text-sm sm:text-base font-medium flex items-center justify-between gap-2 transition-colors ${cls}`}
                  >
                    <span>{opt}</span>
                    {revealed && isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
                    {revealed && isMyChoice && !isCorrect && (
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {!roomState.triviaRevealed && isHost && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => sendEvent({ type: 'trivia:reveal' })}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>كشف الإجابة للجميع</span>
                </button>
              </div>
            )}

            {roomState.triviaRevealed && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 space-y-2">
                <p className="font-bold text-slate-900">{roomState.triviaQuestion.explanation}</p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => sendEvent({ type: 'round:start' })}
                    className="min-h-[44px] px-6 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold"
                  >
                    السؤال التالي
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONLINE FAMILY */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'family' && roomState.familyCard && (
          <div className="rounded-2xl bg-indigo-950 text-white p-6 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200">
              <span>العب مع عيلتك أونلاين · كارت {roomState.roundIndex}</span>
              {roomState.familyTurnPlayerId && (
                <span className="font-bold text-amber-300">
                  الدور على:{' '}
                  {roomState.players.find((p) => p.id === roomState.familyTurnPlayerId)?.name || '—'}
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold leading-relaxed text-balance">
              {roomState.familyCard.question}
            </h2>

            <p className="text-sm sm:text-base text-indigo-200 border-t border-indigo-800/80 pt-4">
              للمناقشة: {roomState.familyCard.followUp}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  soundFX.click();
                  sendEvent({ type: 'family:like' });
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
              >
                <Heart className="w-4 h-4 text-rose-400" />
                <span>سؤال حلو ({roomState.familyLikes?.length || 0})</span>
              </button>

              {isHost && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.spin();
                      sendEvent({ type: 'family:spin_turn' });
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-800 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>تغيير الدور عشوائياً</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.click();
                      sendEvent({ type: 'round:start' });
                    }}
                    className="min-h-[44px] px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-extrabold"
                  >
                    كارت جديد
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ONLINE BUS COMPLETE */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'bus' && (
          <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 sm:p-8 space-y-6">
            <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center text-3xl font-extrabold">
                  {roomState.busLetter}
                </div>
                <div>
                  <p className="text-xs text-slate-300">جولة {roomState.roundIndex}</p>
                  <p className="text-lg font-extrabold">
                    أتوبيس كومبليت بحرف ({roomState.busLetter})
                  </p>
                </div>
              </div>

              {roomState.phase === 'PLAYING' && (
                <div
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-xl font-extrabold tabular-nums ${
                    busTimeLeft <= 10 ? 'bg-rose-600 text-white' : 'bg-slate-800 text-amber-400'
                  }`}
                >
                  <Clock className="w-5 h-5" />
                  <span>{busTimeLeft}ث</span>
                </div>
              )}
            </div>

            {roomState.phase === 'PLAYING' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {currentBusCats.map((cat) => (
                    <div key={cat.key} className="space-y-1">
                      <label className="block text-sm font-bold text-slate-900">{cat.label}</label>
                      <input
                        type="text"
                        value={busInputs[cat.key] || ''}
                        onChange={(e) => handleBusInputChange(cat.key, e.target.value)}
                        placeholder={`${cat.placeholder} بحرف ${roomState.busLetter}`}
                        autoComplete="off"
                        className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-base focus:bg-white focus:border-amber-600 outline-none"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.win();
                    sendEvent({ type: 'bus:stop', answers: busInputs });
                  }}
                  className="w-full min-h-[54px] px-6 py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-extrabold text-base inline-flex items-center justify-center gap-2"
                >
                  <OctagonAlert className="w-5 h-5" />
                  <span>أتوبيس كومبليت! (وقف للكل الآن)</span>
                </button>
              </>
            ) : (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-950">
                  توقفت الجولة بواسطة: {roomState.busStoppedBy || 'انتهاء الوقت'}
                </div>

                <div className="space-y-4">
                  {roomState.players.map((p) => {
                    const evalMap = roomState.busEvaluated?.[p.id] || {};
                    const roundPts = Object.values(evalMap).reduce((s, r) => s + r.points, 0);
                    return (
                      <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-slate-900">{p.name}</span>
                          <span className="text-sm font-extrabold text-emerald-700 tabular-nums">
                            +{roundPts} في الجولة (الإجمالي: {p.score})
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {currentBusCats.map((cat) => {
                            const res = evalMap[cat.key];
                            return (
                              <div key={cat.key} className="bg-white border border-slate-200 rounded-lg p-2 text-xs">
                                <p className="text-slate-500">{cat.label}</p>
                                <p className="font-bold text-slate-900 truncate">
                                  {res?.word || '—'}
                                </p>
                                <p className={res?.valid ? 'text-emerald-700 font-bold' : 'text-rose-600'}>
                                  {res ? `${res.points} نقطة` : '0'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isHost && (
                  <button
                    type="button"
                    onClick={() => sendEvent({ type: 'round:start' })}
                    className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base"
                  >
                    جولة جديدة بحرف جديد
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONLINE EMOJI MOVIES */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'movies' && roomState.movieItem && (
          <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="rounded-2xl bg-slate-900 text-white p-5 sm:p-7 text-center space-y-3">
              <p className="text-xs text-slate-400">اعرف الفيلم المصري أونلاين · جولة {roomState.roundIndex}</p>
              {roomState.movieItem.imageUrl && (
                <div className="w-full max-w-md mx-auto aspect-[16/9] rounded-xl overflow-hidden border border-white/15 bg-slate-800">
                  <img
                    src={roomState.movieItem.imageUrl}
                    alt="لقطة من الفيلم"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="text-4xl sm:text-5xl py-2 tracking-widest">
                {roomState.movieItem.emojis}
              </div>
              <p className="text-xs text-amber-300">تلميح: {roomState.movieItem.hint}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(roomState.movieChoices || []).map((choice) => {
                const myGuess = myPlayerId ? roomState.movieGuesses?.[myPlayerId] : undefined;
                const revealed = roomState.movieRevealed;
                const isCorrect = choice === roomState.movieItem!.title;

                let cls = 'border-slate-200 bg-white text-slate-900 hover:border-rose-600';
                if (revealed) {
                  cls = isCorrect
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                    : 'border-slate-200 bg-slate-50 text-slate-400';
                }

                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={Boolean(myGuess) || Boolean(revealed)}
                    onClick={() => {
                      soundFX.click();
                      sendEvent({ type: 'movie:guess', guess: choice });
                    }}
                    className={`min-h-[54px] p-4 rounded-xl border text-right text-sm sm:text-base font-bold transition-colors ${cls}`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!movieTyped.trim()) return;
                sendEvent({ type: 'movie:guess', guess: movieTyped.trim() });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={movieTyped}
                onChange={(e) => setMovieTyped(e.target.value)}
                disabled={Boolean(myPlayerId && roomState.movieGuesses?.[myPlayerId]?.correct) || Boolean(roomState.movieRevealed)}
                placeholder="أو اكتب اسم الفيلم مباشرة..."
                className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-rose-700 outline-none"
              />
              <button
                type="submit"
                disabled={Boolean(roomState.movieRevealed) || !movieTyped.trim()}
                className="min-h-[46px] px-5 rounded-xl bg-rose-700 text-white text-sm font-bold disabled:opacity-45"
              >
                إرسال
              </button>
            </form>

            {myPlayerId && roomState.movieGuesses?.[myPlayerId] && !roomState.movieRevealed && (
              <p
                className={`text-sm font-bold ${
                  roomState.movieGuesses[myPlayerId].correct ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {roomState.movieGuesses[myPlayerId].correct
                  ? `برافو! إجابتك صحيحة (+${roomState.movieGuesses[myPlayerId].pointsEarned} نقطة) — في انتظار الباقيين`
                  : 'إجابة غير صحيحة!'}
              </p>
            )}

            {!roomState.movieRevealed && isHost && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => sendEvent({ type: 'movie:reveal' })}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
                >
                  كشف اسم الفيلم للجميع
                </button>
              </div>
            )}

            {roomState.movieRevealed && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <p className="font-extrabold text-emerald-950">
                  الفيلم: {roomState.movieItem.title} ({roomState.movieItem.year})
                </p>
                <p className="text-xs text-emerald-900">{roomState.movieItem.actors}</p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => sendEvent({ type: 'round:start' })}
                    className="min-h-[44px] px-6 py-2 rounded-xl bg-rose-700 text-white text-sm font-bold mt-2"
                  >
                    الفيلم التالي
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONLINE LUDO */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'ludo' && roomState.ludoState && (() => {
          const ludo = roomState.ludoState!;
          const currentPart = ludo.participants[ludo.turnIndex];
          const isMyTurn = Boolean(currentPart && currentPart.id === myPlayerId);
          const legalSet = new Set(getLegalLudoMoves(ludo).map((t) => t.id));
          const meta = currentPart ? LUDO_HOUSE_META[currentPart.color] : LUDO_HOUSE_META.red;
          const canRollNow =
            isMyTurn &&
            !ludo.hasRolled &&
            !ludo.winnerHouse &&
            !onlineDiceRolling &&
            !onlineLudoStepped.isStepping;

          const triggerOnlineRoll = () => {
            if (!canRollNow) return;
            soundFX.diceRoll();
            setOnlineDiceRolling(true);
            if (rollTimeoutRef.current) clearTimeout(rollTimeoutRef.current);
            rollTimeoutRef.current = window.setTimeout(() => {
              setOnlineDiceRolling(false);
              sendEvent({ type: 'ludo:roll' });
            }, 640);
          };

          return (
            <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-3 sm:p-5 space-y-3">
              {/* Compact Active Turn Strip right above the board */}
              <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-3.5 h-3.5 rounded-full ${meta.bg} shrink-0`} />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold truncate">
                      دور: {currentPart?.name} ({meta.label})
                    </p>
                    <p className="text-[11px] font-semibold text-amber-300 truncate">
                      {ludo.statusMessage}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 tabular-nums ${
                    canRollNow
                      ? `${meta.bg} text-white`
                      : onlineLudoStepped.isStepping
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {onlineDiceRolling
                    ? 'جاري الرمي...'
                    : onlineLudoStepped.isStepping
                      ? 'بتتحرك خطوة بخطوة...'
                      : ludo.winnerHouse
                        ? 'انتهت اللعبة'
                        : canRollNow
                          ? 'اضغط النرد في نص اللوحة'
                          : ludo.hasRolled && isMyTurn
                            ? `الرقم ${ludo.diceValue} — اختر قطعة`
                            : `دور ${currentPart?.name || ''}`}
                </span>
              </div>

              {/* Center-Dice Ludo Board */}
              <LudoBoardCanvas
                board={ludo}
                displayTokens={onlineLudoStepped.displayTokens}
                animatingTokenId={onlineLudoStepped.animatingTokenId}
                legalIds={legalSet}
                canInteract={
                  isMyTurn &&
                  !onlineDiceRolling &&
                  !onlineLudoStepped.isStepping &&
                  ludo.hasRolled &&
                  !ludo.winnerHouse
                }
                onTokenClick={(tokenId) => {
                  sendEvent({ type: 'ludo:move', tokenId });
                }}
                centerDice={{
                  value: ludo.diceValue,
                  rolling: onlineDiceRolling,
                  disabled: !canRollNow,
                  accentHex: meta.hex,
                  onRoll: triggerOnlineRoll,
                  label: canRollNow ? 'ارمِ النرد' : 'النرد',
                }}
              />

              {ludo.winnerHouse && (
                <div className="rounded-2xl bg-amber-50 border-2 border-amber-400 p-4 text-center space-y-2.5">
                  <Trophy className="w-8 h-8 text-amber-600 mx-auto" />
                  <p className="text-base font-extrabold text-slate-900">
                    فاز بيت {LUDO_HOUSE_META[ludo.winnerHouse].label}!
                  </p>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => sendEvent({ type: 'round:start' })}
                      className="w-full min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-extrabold"
                    >
                      لعبة لودو جديدة
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ludo.participants.map((p, idx) => {
                  const pMeta = LUDO_HOUSE_META[p.color];
                  const active = idx === ludo.turnIndex && !ludo.winnerHouse;
                  return (
                    <div
                      key={p.id}
                      className={`p-2 rounded-xl border flex items-center justify-between text-[11px] ${
                        active
                          ? `${pMeta.lightBg} ${pMeta.border} font-extrabold`
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${pMeta.bg}`} />
                        <span className="truncate">
                          {p.name}
                          {p.id === myPlayerId ? ' (أنت)' : ''}
                        </span>
                      </div>
                      <span className="text-slate-600 tabular-nums shrink-0">
                        {p.finishedCount}/4
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 font-semibold">
                <Star className="w-3.5 h-3.5 text-amber-500" />
                <span>النجوم خانات أمان</span>
              </div>
            </div>
          );
        })()}

        {/* ONLINE DOMINOES */}
        {roomState.phase !== 'LOBBY' && roomState.game === 'domino' && roomState.dominoState && (() => {
          const dom = roomState.dominoState!;
          const myHand = dom.myHand || [];
          const currentPlayer = dom.players[dom.turnIndex];
          const isMyTurn = Boolean(currentPlayer && currentPlayer.id === myPlayerId && !dom.roundWinnerId);

          const handleSelectOnlineTile = (tile: DominoTile) => {
            if (!isMyTurn) return;
            const sides = getPlayableSides(tile, dom.chain);
            if (sides.length === 0) return;
            if (sides.length === 1) {
              soundFX.dominoPlace();
              setSelectedDominoTileId(null);
              sendEvent({ type: 'domino:play', tileId: tile.id, side: sides[0] });
            } else {
              soundFX.click();
              setSelectedDominoTileId((prev) => (prev === tile.id ? null : tile.id));
            }
          };

          return (
            <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-emerald-800">
                    الدومينو أونلاين · جولة {dom.roundNumber} · {DOMINO_VARIANT_META[dom.variant].label}
                  </span>
                </div>
                {isHost && (
                  <div className="flex flex-wrap gap-1">
                    {(Object.keys(DOMINO_VARIANT_META) as DominoVariant[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => sendEvent({ type: 'domino:variant', variant: v })}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border ${
                          dom.variant === v
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {DOMINO_VARIANT_META[v].shortLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Player cards with hidden opponent tile counts */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {dom.players.map((p, idx) => {
                  const active = idx === dom.turnIndex && !dom.roundWinnerId;
                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        active
                          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-extrabold text-slate-900">
                        <span className="truncate">
                          {p.name}
                          {p.id === myPlayerId ? ' (أنت)' : ''}
                        </span>
                        <span className="text-emerald-700 tabular-nums">{p.score}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        الورق: {dom.handCounts[p.id] ?? 0} قطعة
                      </p>
                    </div>
                  );
                })}
              </div>

              <DominoBoardTable
                board={dom}
                hand={myHand}
                canAct={isMyTurn}
                selectedTileId={selectedDominoTileId}
                onSelectTile={handleSelectOnlineTile}
                onPlaySide={(tileId, side) => {
                  soundFX.dominoPlace();
                  setSelectedDominoTileId(null);
                  sendEvent({ type: 'domino:play', tileId, side });
                }}
                onDraw={() => {
                  soundFX.dominoDraw();
                  sendEvent({ type: 'domino:draw' });
                }}
                onPass={() => {
                  soundFX.click();
                  sendEvent({ type: 'domino:pass' });
                }}
              />

              {dom.roundWinnerId && (
                <div className="rounded-xl bg-amber-50 border-2 border-amber-400 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="w-6 h-6 text-amber-600 shrink-0" />
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {dom.roundEndReason}
                      </p>
                      <p className="text-xs text-slate-600">
                        {dom.matchWinnerId ? 'فوز بالماتش الكامل!' : 'اضغط لبدء الجولة التالية'}
                      </p>
                    </div>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => sendEvent({ type: 'round:start' })}
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-extrabold"
                    >
                      {dom.matchWinnerId ? 'ماتش جديد' : 'الجولة التالية'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Live Leaderboard Sidebar */}
      <aside className="lg:col-span-4 bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-700" />
            <h2 className="font-extrabold text-slate-900 tabular-nums">
              اللاعبون ({roomState.players.length}/{roomState.maxPlayers || 10})
            </h2>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => sendEvent({ type: 'room:reset_scores' })}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تصفير</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {sortedPlayers.map((p, idx) => (
            <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 truncate">
                <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <div className="truncate">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {p.name}
                    {p.id === myPlayerId ? ' (أنت)' : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {p.isHost ? 'مدير الغرفة · ' : ''}
                    {p.connected ? 'متصل الآن' : 'غير متصل'}
                  </p>
                </div>
              </div>
              <span className="text-base font-extrabold text-emerald-700 tabular-nums shrink-0">
                {p.score}
              </span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
