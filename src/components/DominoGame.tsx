import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Eye,
  Hand,
  Home,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  DominoBoardState,
  DominoChainItem,
  DominoDeckType,
  DominoTile,
  DominoVariant,
} from '../types';
import {
  DOMINO_DECK_META,
  DOMINO_VARIANT_META,
  DominoEngineData,
  createDominoRound,
  drawFromBoneyard,
  getChainOpenEnds,
  getPlayableSides,
  hasPlayableTile,
  passDominoTurn,
  pickBestDominoBotAction,
  playDominoTile,
  recommendedDeckForPlayers,
  tilesPerPlayerForSetup,
} from '../utils/dominoEngine';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';

interface DominoGameProps {
  onWin?: () => void;
  onPlayOnline?: () => void;
  onBackHome: () => void;
}

interface SeatDraft {
  id: string;
  name: string;
  isBot: boolean;
}

const DEFAULT_NAMES = [
  'أنت',
  'اللاعب 2',
  'اللاعب 3',
  'اللاعب 4',
  'اللاعب 5',
  'اللاعب 6',
  'اللاعب 7',
  'اللاعب 8',
  'اللاعب 9',
  'اللاعب 10',
];

function buildSeats(count: number, defaultBots = true): SeatDraft[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `dp-${idx + 1}`,
    name: idx === 0 ? 'أنت' : DEFAULT_NAMES[idx],
    isBot: defaultBots && idx > 0,
  }));
}

// Render crisp ivory pips for values 0..12
const PIP_GRID_3X3: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function PipHalf({ value, compact = false }: { value: number; compact?: boolean }) {
  if (value > 6) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <span
          className={`font-extrabold tabular-nums leading-none ${
            compact ? 'text-xs' : 'text-sm sm:text-base'
          } ${
            value === 7
              ? 'text-indigo-700'
              : value === 8
                ? 'text-emerald-700'
                : value === 9
                  ? 'text-amber-700'
                  : value === 10
                    ? 'text-rose-700'
                    : 'text-slate-900'
          }`}
        >
          {value}
        </span>
      </div>
    );
  }

  const activePips = PIP_GRID_3X3[value] || [];
  const pipColors: Record<number, string> = {
    1: 'bg-rose-600',
    2: 'bg-sky-700',
    3: 'bg-emerald-700',
    4: 'bg-indigo-800',
    5: 'bg-amber-600',
    6: 'bg-slate-900',
  };
  const pipCls = pipColors[value] || 'bg-slate-900';

  return (
    <div className="w-full h-full grid grid-cols-3 grid-rows-3 place-items-center p-1">
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={
            activePips.includes(idx)
              ? `${compact ? 'w-1.5 h-1.5' : 'w-2 h-2'} rounded-full ${pipCls}`
              : 'w-1 h-1 opacity-0'
          }
        />
      ))}
    </div>
  );
}

export const DominoChainPiece: React.FC<{ item: DominoChainItem }> = ({ item }) => {
  if (item.isDouble) {
    return (
      <div
        dir="ltr"
        className="w-9 h-16 sm:w-10 sm:h-[72px] rounded-lg bg-gradient-to-b from-stone-50 to-stone-200 border border-stone-400 shadow-md flex flex-col shrink-0 overflow-hidden"
      >
        <div className="flex-1 border-b border-stone-400">
          <PipHalf value={item.left} compact />
        </div>
        <div className="flex-1">
          <PipHalf value={item.right} compact />
        </div>
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className="w-16 h-9 sm:w-[72px] sm:h-10 rounded-lg bg-gradient-to-r from-stone-50 to-stone-200 border border-stone-400 shadow-md flex flex-row shrink-0 overflow-hidden"
    >
      <div className="flex-1 border-r border-stone-400">
        <PipHalf value={item.left} compact />
      </div>
      <div className="flex-1">
        <PipHalf value={item.right} compact />
      </div>
    </div>
  );
};

export const DominoHandPiece: React.FC<{
  tile: DominoTile;
  playable: boolean;
  selected?: boolean;
  onClick: () => void;
}> = ({ tile, playable, selected = false, onClick }) => {
  return (
    <button
      type="button"
      disabled={!playable}
      onClick={onClick}
      dir="ltr"
      aria-label={`دومينو ${tile.a} و ${tile.b}`}
      className={`w-12 h-22 sm:w-14 sm:h-24 rounded-xl bg-gradient-to-b from-white to-stone-200 border-2 shadow-md flex flex-col overflow-hidden transition-all shrink-0 ${
        selected
          ? 'border-amber-500 ring-2 ring-amber-300 -translate-y-2'
          : playable
            ? 'border-emerald-600 hover:-translate-y-1 cursor-pointer'
            : 'border-stone-300 opacity-50 cursor-not-allowed'
      }`}
    >
      <div className="flex-1 w-full border-b-2 border-stone-300">
        <PipHalf value={tile.a} />
      </div>
      <div className="flex-1 w-full">
        <PipHalf value={tile.b} />
      </div>
    </button>
  );
};

export const DominoBoardTable: React.FC<{
  board: DominoBoardState;
  hand: DominoTile[];
  canAct: boolean;
  selectedTileId: string | null;
  onSelectTile: (tile: DominoTile) => void;
  onPlaySide: (tileId: string, side: 'left' | 'right') => void;
  onDraw: () => void;
  onPass: () => void;
}> = ({
  board,
  hand,
  canAct,
  selectedTileId,
  onSelectTile,
  onPlaySide,
  onDraw,
  onPass,
}) => {
  const { leftPip, rightPip, openSum } = useMemo(
    () => getChainOpenEnds(board.chain),
    [board.chain]
  );

  const selectedTile = hand.find((t) => t.id === selectedTileId) || null;
  const selectedSides = selectedTile ? getPlayableSides(selectedTile, board.chain) : [];
  const anyPlayable = canAct && hasPlayableTile(hand, board.chain);
  const canDraw =
    canAct &&
    !anyPlayable &&
    board.variant !== 'block' &&
    board.boneyardCount > 0;
  const canPass =
    canAct &&
    !anyPlayable &&
    (board.variant === 'block' || board.boneyardCount === 0);

  return (
    <div className="space-y-4">
      {/* Classic Green Felt Domino Table */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950 border-4 border-amber-800/80 shadow-2xl p-4 sm:p-5 text-white space-y-4">
        {/* Table Telemetry Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 tabular-nums">
            <span className="font-bold text-emerald-200">
              {DOMINO_VARIANT_META[board.variant].shortLabel}
            </span>
            {board.chain.length > 0 && (
              <>
                <span className="text-emerald-400">·</span>
                <span className="font-extrabold text-amber-300">
                  يسار: {leftPip} | يمين: {rightPip}
                </span>
                {(board.variant === 'american' || board.variant === 'threes') && (
                  <>
                    <span className="text-emerald-400">·</span>
                    <span className="font-extrabold text-white">
                      مجموع الطرفين: {openSum}
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <span className="font-bold text-amber-200 tabular-nums">
            {board.variant === 'block'
              ? 'بدون سحب (بلوك)'
              : `السوق: ${board.boneyardCount} قطعة`}
          </span>
        </div>

        {/* Choose Side Prompt when a tile fits BOTH ends */}
        {selectedTile && selectedSides.length === 2 && (
          <div className="rounded-xl bg-amber-400 text-slate-950 p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-extrabold">
              القطعة [{selectedTile.a}|{selectedTile.b}] تنفع في الطرفين — تحب تحطها فين؟
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPlaySide(selectedTile.id, 'left')}
                className="min-h-[38px] px-4 rounded-lg bg-slate-950 text-white text-xs font-extrabold"
              >
                الطرف الأيسر ({leftPip})
              </button>
              <button
                type="button"
                onClick={() => onPlaySide(selectedTile.id, 'right')}
                className="min-h-[38px] px-4 rounded-lg bg-slate-950 text-white text-xs font-extrabold"
              >
                الطرف الأيمن ({rightPip})
              </button>
            </div>
          </div>
        )}

        {/* Horizontal Scrollable Chain */}
        <div
          dir="ltr"
          className="min-h-[120px] sm:min-h-[140px] rounded-xl bg-emerald-950/70 border border-white/10 p-3 sm:p-4 flex items-center gap-1.5 overflow-x-auto"
        >
          {board.chain.length === 0 ? (
            <div dir="rtl" className="w-full text-center text-xs sm:text-sm text-emerald-200/80 font-semibold">
              الطاولة فاضية — اللاعب الأول يحط أول قطعة دومينو
            </div>
          ) : (
            <div className="flex items-center gap-1 mx-auto px-2">
              {board.chain.map((item) => (
                <DominoChainPiece key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* Visible Face-Down Boneyard ("الورق اللي بره") Right in Front of the Player */}
        <div
          className={`rounded-xl border p-3 space-y-2 transition-colors ${
            canDraw
              ? 'bg-amber-400/15 border-amber-400/75'
              : 'bg-emerald-950/60 border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Hand className={`w-4 h-4 ${canDraw ? 'text-amber-300' : 'text-emerald-300'}`} />
              <span className="font-extrabold text-white tabular-nums">
                {board.variant === 'block'
                  ? 'السوق مغلق (وضع البلوك بدون سحب)'
                  : `الورق اللي بره (السوق): ${board.boneyardCount} قطعة`}
              </span>
            </div>

            {canDraw ? (
              <span className="text-[11px] sm:text-xs font-extrabold text-amber-300">
                اضغط على أي قطعة مقلوبة للسحب
              </span>
            ) : canPass ? (
              <button
                type="button"
                onClick={onPass}
                className="min-h-[36px] px-3.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>باس (تخطي الدور)</span>
              </button>
            ) : board.variant !== 'block' && board.boneyardCount > 0 ? (
              <span className="text-[11px] text-emerald-200/80">
                {anyPlayable ? 'عندك ورقة تنفع تتلعب من يدك' : 'في انتظار الدور'}
              </span>
            ) : null}
          </div>

          {board.variant !== 'block' && (
            board.boneyardCount > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {Array.from({ length: Math.min(board.boneyardCount, 14) }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canDraw}
                    onClick={onDraw}
                    aria-label="سحب قطعة من الورق اللي بره"
                    className={`w-8 h-12 sm:w-9 sm:h-14 rounded-lg border-2 flex flex-col items-center justify-between p-1 transition-transform touch-manipulation ${
                      canDraw
                        ? 'bg-gradient-to-b from-stone-700 to-stone-900 border-amber-400 shadow-md hover:-translate-y-1 cursor-pointer active:scale-95'
                        : 'bg-gradient-to-b from-stone-700/80 to-stone-900/85 border-stone-500/70 opacity-75 cursor-default'
                    }`}
                  >
                    <span className="w-full h-1 rounded-full bg-white/10" />
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        canDraw ? 'bg-amber-400' : 'bg-amber-500/70'
                      }`}
                    />
                    <span className="w-full h-1 rounded-full bg-white/10" />
                  </button>
                ))}
                {board.boneyardCount > 14 && (
                  <span className="px-2 py-1 rounded-lg bg-emerald-900/90 border border-white/15 text-xs font-extrabold text-amber-200 tabular-nums">
                    +{board.boneyardCount - 14}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-emerald-200/70">
                تم سحب كل الورق اللي بره — السوق فاضي (0 قطعة)
              </p>
            )
          )}
        </div>

        {/* Status Message */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold text-amber-200">
            {board.statusMessage}
          </p>
          {canDraw && (
            <button
              type="button"
              onClick={onDraw}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>اسحب قطعة الآن ({board.boneyardCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Player Hand Rack */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
          <span>ورقك المتاح ({hand.length})</span>
          {canAct && (
            <span className={anyPlayable ? 'text-emerald-700' : 'text-amber-700'}>
              {anyPlayable
                ? 'اضغط على القطعة المحددة بالأخضر للعبها'
                : canDraw
                  ? 'لا يوجد ورق مطابق — اسحب من السوق'
                  : 'لا يوجد ورق مطابق — اضغط باس'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 min-h-[100px]">
          {hand.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد قطع في اليد</p>
          ) : (
            hand.map((tile) => {
              const sides = canAct ? getPlayableSides(tile, board.chain) : [];
              return (
                <DominoHandPiece
                  key={tile.id}
                  tile={tile}
                  playable={sides.length > 0}
                  selected={selectedTileId === tile.id}
                  onClick={() => onSelectTile(tile)}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const DominoGame: React.FC<DominoGameProps> = ({
  onWin,
  onPlayOnline,
  onBackHome,
}) => {
  const [phase, setPhase] = useState<'SETUP' | 'PLAYING'>('SETUP');
  const [variant, setVariant] = useState<DominoVariant>('draw');
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [deckType, setDeckType] = useState<DominoDeckType>('d6');
  const [targetScore, setTargetScore] = useState<number>(100);
  const [seats, setSeats] = useState<SeatDraft[]>(() => buildSeats(2, true));
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const [engine, setEngine] = useState<DominoEngineData | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [privacyReadyPlayerId, setPrivacyReadyPlayerId] = useState<string | null>(null);
  const winReportedRef = useRef(false);

  const handleSetCount = (count: number) => {
    const clamped = Math.max(2, Math.min(10, count));
    setPlayerCount(clamped);
    setDeckType(recommendedDeckForPlayers(clamped));
    setSeats((prev) => {
      if (clamped <= prev.length) return prev.slice(0, clamped);
      const extras = Array.from({ length: clamped - prev.length }, (_, i) => ({
        id: `dp-${prev.length + i + 1}`,
        name: DEFAULT_NAMES[prev.length + i],
        isBot: prev.every((p, pIdx) => pIdx === 0 || p.isBot),
      }));
      return [...prev, ...extras];
    });
    soundFX.click();
  };

  const handleSelectVariant = (v: DominoVariant) => {
    setVariant(v);
    if (v === 'egyptian') setTargetScore(101);
    else if (v === 'american') setTargetScore(150);
    else setTargetScore(100);
    soundFX.click();
  };

  const startMatch = () => {
    soundFX.correct();
    winReportedRef.current = false;
    const round = createDominoRound(seats, variant, deckType, targetScore, 1);
    setEngine(round);
    setSelectedTileId(null);
    const humanCount = seats.filter((s) => !s.isBot).length;
    const active = round.state.players[round.state.turnIndex];
    setPrivacyReadyPlayerId(humanCount <= 1 ? active.id : null);
    setPhase('PLAYING');
  };

  const startNextRound = () => {
    if (!engine) return;
    soundFX.click();
    const next = createDominoRound(
      engine.state.players,
      engine.state.variant,
      engine.state.deckType,
      engine.state.targetScore,
      engine.state.roundNumber + 1
    );
    setEngine(next);
    setSelectedTileId(null);
    const humanCount = next.state.players.filter((p) => !p.isBot).length;
    const active = next.state.players[next.state.turnIndex];
    setPrivacyReadyPlayerId(humanCount <= 1 ? active.id : null);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const applyPlayerPlay = (playerId: string, tileId: string, side: 'left' | 'right') => {
    if (!engine) return;
    const next = playDominoTile(engine, playerId, tileId, side);
    if (next === engine) return;

    soundFX.dominoPlace();
    if (next.state.lastPointsScored > 0 && !next.state.roundWinnerId) {
      soundFX.correct();
    }
    if (next.state.roundWinnerId) {
      soundFX.win();
      if (next.state.matchWinnerId && !winReportedRef.current) {
        winReportedRef.current = true;
        onWin?.();
      }
    }
    setEngine(next);
    setSelectedTileId(null);
  };

  const handleSelectTile = (tile: DominoTile) => {
    if (!engine) return;
    const active = engine.state.players[engine.state.turnIndex];
    if (!active || active.isBot || engine.state.roundWinnerId) return;

    const sides = getPlayableSides(tile, engine.state.chain);
    if (sides.length === 0) return;

    if (sides.length === 1) {
      applyPlayerPlay(active.id, tile.id, sides[0]);
    } else {
      soundFX.click();
      setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
    }
  };

  const handleDraw = () => {
    if (!engine) return;
    const active = engine.state.players[engine.state.turnIndex];
    if (!active || active.isBot) return;
    soundFX.dominoDraw();
    setEngine((prev) => (prev ? drawFromBoneyard(prev, active.id) : prev));
  };

  const handlePass = () => {
    if (!engine) return;
    const active = engine.state.players[engine.state.turnIndex];
    if (!active || active.isBot) return;
    soundFX.click();
    setEngine((prev) => (prev ? passDominoTurn(prev, active.id) : prev));
  };

  // Bot automation
  useEffect(() => {
    if (phase !== 'PLAYING' || !engine || engine.state.roundWinnerId) return;
    const active = engine.state.players[engine.state.turnIndex];
    if (!active?.isBot) return;

    const timer = window.setTimeout(() => {
      const decision = pickBestDominoBotAction(engine, active.id);
      if (decision.action === 'play') {
        applyPlayerPlay(active.id, decision.tileId, decision.side);
      } else if (decision.action === 'draw') {
        soundFX.dominoDraw();
        setEngine((prev) => (prev ? drawFromBoneyard(prev, active.id) : prev));
      } else {
        soundFX.click();
        setEngine((prev) => (prev ? passDominoTurn(prev, active.id) : prev));
      }
    }, 700);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, engine]);

  if (phase === 'SETUP' || !engine) {
    const perPlayer = tilesPerPlayerForSetup(playerCount, deckType);
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 sm:p-7 space-y-6">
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
                <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900">
                  الدومينو الأصلية
                </h1>
                <p className="text-[11px] text-emerald-700 font-semibold">
                  عادية · أمريكي (All Fives) · بلوك · مصري 101 · مضاعفات 3
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onPlayOnline && (
                <button
                  type="button"
                  onClick={onPlayOnline}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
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

          {/* All Domino Game Modes */}
          <div className="space-y-2.5">
            <label className="block text-sm font-extrabold text-slate-900">
              اختر طريقة اللعب:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(DOMINO_VARIANT_META) as DominoVariant[]).map((vKey) => {
                const info = DOMINO_VARIANT_META[vKey];
                const active = variant === vKey;
                return (
                  <button
                    key={vKey}
                    type="button"
                    onClick={() => handleSelectVariant(vKey)}
                    className={`p-3.5 rounded-xl border text-right transition-colors space-y-1 ${
                      active
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold">{info.label}</p>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {info.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Player Count 2..10 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>عدد اللاعبين (من 2 إلى 10):</span>
              </label>
              <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                {playerCount} لاعبين ({perPlayer} قطع لكل لاعب)
              </span>
            </div>

            <div className="grid grid-cols-9 gap-1.5">
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleSetCount(num)}
                  className={`min-h-[42px] rounded-xl font-extrabold text-sm tabular-nums transition-colors ${
                    playerCount === num
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {/* Domino Set & Target Score */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-slate-700">
                نوع الطقم (حسب عدد اللاعبين)
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(['d6', 'd9', 'd12'] as DominoDeckType[]).map((dt) => {
                  const invalid = dt === 'd6' && playerCount > 6;
                  return (
                    <button
                      key={dt}
                      type="button"
                      disabled={invalid}
                      onClick={() => setDeckType(dt)}
                      className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-40 ${
                        deckType === dt
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {dt === 'd6' ? 'دوبل 6' : dt === 'd9' ? 'دوبل 9' : 'دوبل 12'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-slate-700">
                نقاط الفوز بالمباراة
              </label>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {[50, 100, 101, 150].map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => setTargetScore(pts)}
                    className={`min-h-[38px] rounded-lg text-xs font-bold tabular-nums transition-colors ${
                      targetScore === pts
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    {pts}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Player Roster 2..10 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {seats.map((seat, idx) => (
              <div
                key={seat.id}
                className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50"
              >
                <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={seat.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSeats((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, name: val } : s))
                    );
                  }}
                  maxLength={16}
                  className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 outline-none focus:border-emerald-700"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSeats((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, isBot: !s.isBot } : s))
                    )
                  }
                  className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                    seat.isBot
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {seat.isBot ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  <span>{seat.isBot ? 'كمبيوتر' : 'بشري'}</span>
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={startMatch}
            className="w-full min-h-[52px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-base inline-flex items-center justify-center gap-2 shadow-lg"
          >
            <Play className="w-5 h-5" />
            <span>ابدأ الدومينو الآن</span>
          </button>
        </div>
      </div>
    );
  }

  const { state, hands } = engine;
  const activePlayer = state.players[state.turnIndex];
  const humanPlayers = state.players.filter((p) => !p.isBot);
  const needsPrivacyShield =
    humanPlayers.length > 1 &&
    !activePlayer.isBot &&
    !state.roundWinnerId &&
    privacyReadyPlayerId !== activePlayer.id;

  const displayedHand = needsPrivacyShield
    ? []
    : activePlayer.isBot
      ? hands[humanPlayers[0]?.id || state.players[0].id] || []
      : hands[activePlayer.id] || [];

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Compact Header */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>الرئيسية</span>
          </button>
          <span className="text-xs sm:text-sm font-extrabold text-slate-900">
            {DOMINO_VARIANT_META[state.variant].shortLabel} · جولة {state.roundNumber} (الهدف: {state.targetScore})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhase('SETUP')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعدادات جديدة</span>
          </button>
          {onPlayOnline && (
            <button
              type="button"
              onClick={onPlayOnline}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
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

      {/* Players Scoreboard Strip (up to 10) */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-md rounded-2xl p-3 flex flex-wrap items-center gap-2">
        {state.players.map((p, idx) => {
          const isTurn = idx === state.turnIndex && !state.roundWinnerId;
          const count = state.handCounts[p.id] ?? 0;
          return (
            <div
              key={p.id}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 tabular-nums ${
                isTurn
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <span>{p.name}</span>
              <span className="text-emerald-700 font-extrabold">{p.score}ن</span>
              <span className="text-slate-400">({count} قطعة)</span>
            </div>
          );
        })}
      </div>

      {/* Round / Match End Banner */}
      {state.roundWinnerId && (
        <div className="bg-amber-400 text-slate-950 rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 shrink-0" />
            <div>
              <p className="text-base sm:text-lg font-extrabold">{state.statusMessage}</p>
              <p className="text-xs font-semibold">
                {state.matchWinnerId
                  ? 'انتهت المباراة بالكامل!'
                  : 'اضغط لبدء الجولة التالية واستكمال النقاط.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={state.matchWinnerId ? startMatch : startNextRound}
            className="min-h-[44px] px-6 py-2 rounded-xl bg-slate-950 text-white text-sm font-extrabold"
          >
            {state.matchWinnerId ? 'مباراة جديدة' : 'الجولة التالية'}
          </button>
        </div>
      )}

      {/* Privacy Cover for Pass-and-Play (when >=2 human players share one phone) */}
      {needsPrivacyShield ? (
        <div className="bg-slate-900 text-white rounded-2xl p-8 text-center space-y-4 shadow-xl">
          <Eye className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-xl sm:text-2xl font-extrabold">
            مرّر الموبايل إلى: {activePlayer.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            عشان محدش يشوف ورقك، اضغط الزر لما تمسك الجهاز في إيدك
          </p>
          <button
            type="button"
            onClick={() => {
              soundFX.click();
              setPrivacyReadyPlayerId(activePlayer.id);
            }}
            className="min-h-[48px] px-8 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
          >
            أنا {activePlayer.name} — اكشف ورقي
          </button>
        </div>
      ) : (
        <DominoBoardTable
          board={state}
          hand={displayedHand}
          canAct={!activePlayer.isBot && !state.roundWinnerId}
          selectedTileId={selectedTileId}
          onSelectTile={handleSelectTile}
          onPlaySide={(tileId, side) => applyPlayerPlay(activePlayer.id, tileId, side)}
          onDraw={handleDraw}
          onPass={handlePass}
        />
      )}
    </div>
  );
};
