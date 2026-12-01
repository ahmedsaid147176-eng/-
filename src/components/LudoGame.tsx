import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  RotateCcw,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Bot,
  User,
  Play,
} from 'lucide-react';
import {
  LudoBoardState,
  LudoHouseColor,
  LudoToken,
} from '../types';
import {
  LUDO_HOME_STRETCH_COORDS,
  LUDO_HOUSE_META,
  LUDO_OUTER_COORDS,
  LUDO_SAFE_GLOBAL_INDICES,
  applyLudoMove,
  applyLudoRoll,
  createInitialLudoState,
  getLegalLudoMoves,
  getTokenBoardCoord,
  pickBestLudoBotMove,
} from '../utils/ludoEngine';
import { isSoundEnabled, setSoundEnabled, soundFX } from '../utils/sound';
import { RealisticDice3D } from './RealisticDice3D';

interface LudoGameProps {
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
  'اللاعب 1',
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

function buildInitialSeats(count: number): SeatDraft[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `lp-${idx + 1}`,
    name: DEFAULT_NAMES[idx],
    isBot: false,
  }));
}

// Lookup maps for classic 15x15 cells
const OUTER_CELL_KEY = new Map<string, number>();
LUDO_OUTER_COORDS.forEach(([r, c], idx) => OUTER_CELL_KEY.set(`${r},${c}`, idx));

const STRETCH_CELL_COLOR = new Map<string, LudoHouseColor>();
(Object.keys(LUDO_HOME_STRETCH_COORDS) as LudoHouseColor[]).forEach((color) => {
  LUDO_HOME_STRETCH_COORDS[color].forEach(([r, c]) => {
    STRETCH_CELL_COLOR.set(`${r},${c}`, color);
  });
});

/**
 * Animates online WebSocket Ludo token updates step-by-step square-by-square
 * with synchronized wooden pawn hop sounds.
 */
export function useOnlineSteppedLudoTokens(ludoState: LudoBoardState | undefined): {
  displayTokens: LudoToken[] | undefined;
  animatingTokenId: string | null;
  isStepping: boolean;
} {
  const [displayTokens, setDisplayTokens] = useState<LudoToken[] | undefined>(
    ludoState?.tokens
  );
  const [animatingTokenId, setAnimatingTokenId] = useState<string | null>(null);
  const [isStepping, setIsStepping] = useState(false);

  const prevSnapshotRef = useRef<LudoToken[] | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    if (!ludoState) {
      prevSnapshotRef.current = null;
      setDisplayTokens(undefined);
      setAnimatingTokenId(null);
      setIsStepping(false);
      return;
    }

    const prevTokens = prevSnapshotRef.current;
    const nextTokens = ludoState.tokens;
    prevSnapshotRef.current = nextTokens.map((t) => ({ ...t }));

    if (!prevTokens || prevTokens.length !== nextTokens.length) {
      setDisplayTokens(nextTokens);
      setAnimatingTokenId(null);
      setIsStepping(false);
      return;
    }

    // Detect single moving token that stepped forward
    let movedPrev: LudoToken | null = null;
    let movedNext: LudoToken | null = null;

    for (const nt of nextTokens) {
      const pt = prevTokens.find((p) => p.id === nt.id);
      if (!pt) continue;
      const exitedYard = pt.progress === -1 && nt.progress === 0;
      const steppedForward =
        pt.progress >= 0 && nt.progress > pt.progress && nt.progress <= pt.progress + 6;
      if (exitedYard || steppedForward) {
        movedPrev = pt;
        movedNext = nt;
        break;
      }
    }

    if (!movedPrev || !movedNext) {
      setDisplayTokens(nextTokens);
      setAnimatingTokenId(null);
      setIsStepping(false);
      return;
    }

    const didCapture = prevTokens.some((pt) => {
      const nt = nextTokens.find((t) => t.id === pt.id);
      return nt && pt.progress >= 0 && nt.progress === -1;
    });

    if (movedPrev.progress === -1 && movedNext.progress === 0) {
      setIsStepping(true);
      setAnimatingTokenId(movedNext.id);
      setDisplayTokens(
        prevTokens.map((t) => (t.id === movedNext!.id ? { ...t, progress: 0 } : t))
      );
      soundFX.pawnExitYard();
      const endTimer = window.setTimeout(() => {
        setDisplayTokens(nextTokens);
        setAnimatingTokenId(null);
        setIsStepping(false);
      }, 210);
      timersRef.current.push(endTimer);
      return () => {
        timersRef.current.forEach((id) => window.clearTimeout(id));
      };
    }

    const startProg = movedPrev.progress;
    const totalSteps = movedNext.progress - startProg;
    const stepMs = 155;
    setIsStepping(true);
    setAnimatingTokenId(movedNext.id);

    for (let s = 1; s <= totalSteps; s++) {
      const tId = window.setTimeout(() => {
        const curProg = startProg + s;
        setDisplayTokens(
          prevTokens.map((t) =>
            t.id === movedNext!.id ? { ...t, progress: curProg } : t
          )
        );
        soundFX.hop(s);
      }, (s - 1) * stepMs);
      timersRef.current.push(tId);
    }

    const finishId = window.setTimeout(() => {
      setDisplayTokens(nextTokens);
      setAnimatingTokenId(null);
      setIsStepping(false);
      if (ludoState.winnerHouse) {
        soundFX.win();
      } else if (didCapture) {
        soundFX.capture();
      } else if (movedNext!.progress === 56) {
        soundFX.correct();
      }
    }, totalSteps * stepMs + 80);
    timersRef.current.push(finishId);

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, [ludoState]);

  return { displayTokens, animatingTokenId, isStepping };
}

export interface CenterDiceProps {
  value: number | null;
  rolling: boolean;
  disabled: boolean;
  accentHex: string;
  onRoll: () => void;
  label?: string;
}

export const LudoBoardCanvas: React.FC<{
  board: LudoBoardState;
  displayTokens?: LudoToken[];
  animatingTokenId?: string | null;
  legalIds: Set<string>;
  canInteract: boolean;
  onTokenClick: (tokenId: string) => void;
  centerDice?: CenterDiceProps;
}> = ({
  board,
  displayTokens,
  animatingTokenId = null,
  legalIds,
  canInteract,
  onTokenClick,
  centerDice,
}) => {
  const activeTokens = displayTokens || board.tokens;

  const tokensByCell = useMemo(() => {
    const map = new Map<string, LudoToken[]>();
    for (const token of activeTokens) {
      const coord = getTokenBoardCoord(token);
      if (coord) {
        const key = `${coord.row},${coord.col}`;
        const list = map.get(key) || [];
        list.push(token);
        map.set(key, list);
      }
    }
    return map;
  }, [activeTokens]);

  const finishedCounts = useMemo(() => {
    const counts: Record<LudoHouseColor, number> = {
      red: 0,
      green: 0,
      yellow: 0,
      blue: 0,
    };
    for (const t of activeTokens) {
      if (t.progress === 56) counts[t.color] += 1;
    }
    return counts;
  }, [activeTokens]);

  const renderTokenDisc = (token: LudoToken, compact = false) => {
    const isLegal = canInteract && legalIds.has(token.id);
    const isMoving = animatingTokenId === token.id;
    const meta = LUDO_HOUSE_META[token.color];
    return (
      <button
        key={token.id}
        type="button"
        disabled={!isLegal}
        onClick={() => isLegal && onTokenClick(token.id)}
        aria-label={`قطعة ${meta.label}`}
        className={`relative rounded-full border-2 border-white shadow-md flex items-center justify-center transition-transform duration-150 touch-manipulation ${
          compact
            ? 'w-3.5 h-3.5 sm:w-4 sm:h-4'
            : 'w-[19px] h-[19px] sm:w-6 sm:h-6'
        } ${meta.bg} ${
          isMoving
            ? 'scale-125 ring-2 sm:ring-3 ring-white shadow-xl z-30'
            : isLegal
              ? 'ring-2 sm:ring-3 ring-amber-300 scale-115 cursor-pointer animate-bounce z-20'
              : 'cursor-default z-10'
        }`}
      >
        <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white/85" />
      </button>
    );
  };

  const renderYard = (
    house: LudoHouseColor,
    gridAreaStyle: React.CSSProperties
  ) => {
    const active = board.activeHouses.includes(house);
    const meta = LUDO_HOUSE_META[house];
    const yardList = activeTokens.filter((t) => t.color === house);

    return (
      <div
        key={`yard-${house}`}
        style={gridAreaStyle}
        className={`p-1.5 sm:p-3 border border-slate-300 flex items-center justify-center ${
          meta.bg
        } ${!active ? 'opacity-40 grayscale-[35%]' : ''}`}
      >
        <div className="w-full h-full bg-white rounded-xl sm:rounded-2xl p-1.5 sm:p-3 grid grid-cols-2 grid-rows-2 gap-1 sm:gap-2.5 place-items-center shadow-inner">
          {active ? (
            yardList.map((token) => {
              const inYard = token.progress === -1;
              return (
                <div
                  key={token.id}
                  className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full ${meta.lightBg} border border-slate-200 flex items-center justify-center`}
                >
                  {inYard ? (
                    renderTokenDisc(token)
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-300/60" />
                  )}
                </div>
              );
            })
          ) : (
            <span className="col-span-2 row-span-2 text-[10px] font-bold text-slate-400">
              {meta.label}
            </span>
          )}
        </div>
      </div>
    );
  };

  // Build individual track cells outside the 4 (6x6) yards and (3x3) center goal
  const trackCells: React.ReactNode[] = [];
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const inTopLeft = r < 6 && c < 6;
      const inTopRight = r < 6 && c > 8;
      const inBotRight = r > 8 && c > 8;
      const inBotLeft = r > 8 && c < 6;
      const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
      if (inTopLeft || inTopRight || inBotRight || inBotLeft || inCenter) continue;

      const key = `${r},${c}`;
      const outerIdx = OUTER_CELL_KEY.get(key);
      const stretchColor = STRETCH_CELL_COLOR.get(key);

      let bgClass = 'bg-white';
      let isStartSquareFor: LudoHouseColor | null = null;
      if (outerIdx === 0) isStartSquareFor = 'red';
      else if (outerIdx === 13) isStartSquareFor = 'green';
      else if (outerIdx === 26) isStartSquareFor = 'yellow';
      else if (outerIdx === 39) isStartSquareFor = 'blue';

      if (isStartSquareFor) {
        bgClass = `${LUDO_HOUSE_META[isStartSquareFor].bg} text-white`;
      } else if (stretchColor) {
        bgClass = `${LUDO_HOUSE_META[stretchColor].bg} text-white`;
      }

      const isStarSafe = outerIdx !== undefined && LUDO_SAFE_GLOBAL_INDICES.has(outerIdx);
      const cellTokens = tokensByCell.get(key) || [];

      trackCells.push(
        <div
          key={key}
          style={{
            gridRowStart: r + 1,
            gridColumnStart: c + 1,
          }}
          className={`relative border-[0.5px] border-slate-300 flex items-center justify-center ${bgClass}`}
        >
          {isStarSafe && cellTokens.length === 0 && (
            <Star
              className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 ${
                isStartSquareFor ? 'text-white fill-white/80' : 'text-amber-500 fill-amber-300'
              }`}
            />
          )}
          {cellTokens.length > 0 && (
            <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-0.5 p-0.5">
              {cellTokens.map((t) => renderTokenDisc(t, cellTokens.length > 1))}
            </div>
          )}
        </div>
      );
    }
  }

  return (
    <div
      dir="ltr"
      className="w-full max-w-[min(95vw,520px)] aspect-square mx-auto bg-white rounded-2xl p-1 sm:p-2 border-[3px] sm:border-4 border-amber-700/85 shadow-2xl select-none touch-manipulation"
    >
      <div
        className="w-full h-full grid rounded-xl overflow-hidden border border-slate-400 bg-slate-100"
        style={{
          gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
          gridTemplateRows: 'repeat(15, minmax(0, 1fr))',
        }}
      >
        {/* 4 Corner Yards */}
        {renderYard('red', { gridRow: '1 / 7', gridColumn: '1 / 7' })}
        {renderYard('green', { gridRow: '1 / 7', gridColumn: '10 / 16' })}
        {renderYard('yellow', { gridRow: '10 / 16', gridColumn: '10 / 16' })}
        {renderYard('blue', { gridRow: '10 / 16', gridColumn: '1 / 7' })}

        {/* Center 3x3 Classic 4-Triangle Goal + Live 3D Dice Right in the Middle */}
        <div
          style={{ gridRow: '7 / 10', gridColumn: '7 / 10' }}
          className="relative border border-slate-400 overflow-visible bg-white z-20"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full block">
            {/* Top Green Triangle */}
            <polygon points="0,0 100,0 50,50" fill="#059669" stroke="#ffffff" strokeWidth="1.5" />
            {/* Right Yellow Triangle */}
            <polygon points="100,0 100,100 50,50" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
            {/* Bottom Blue Triangle */}
            <polygon points="0,100 100,100 50,50" fill="#0284c7" stroke="#ffffff" strokeWidth="1.5" />
            {/* Left Red Triangle */}
            <polygon points="0,0 0,100 50,50" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
          </svg>

          {/* Finished counters tucked cleanly at outer triangle edges */}
          <span className="absolute left-0.5 top-1/2 -translate-y-1/2 text-[9px] sm:text-[10px] font-extrabold text-white drop-shadow pointer-events-none">
            {finishedCounts.red > 0 ? finishedCounts.red : ''}
          </span>
          <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[9px] sm:text-[10px] font-extrabold text-white drop-shadow pointer-events-none">
            {finishedCounts.green > 0 ? finishedCounts.green : ''}
          </span>
          <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[9px] sm:text-[10px] font-extrabold text-slate-900 pointer-events-none">
            {finishedCounts.yellow > 0 ? finishedCounts.yellow : ''}
          </span>
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[9px] sm:text-[10px] font-extrabold text-white drop-shadow pointer-events-none">
            {finishedCounts.blue > 0 ? finishedCounts.blue : ''}
          </span>

          {/* Interactive 3D Dice inside the center of the Ludo map */}
          {centerDice && (
            <div className="absolute inset-0 flex items-center justify-center">
              <RealisticDice3D
                variant="boardCenter"
                value={centerDice.value}
                rolling={centerDice.rolling}
                disabled={centerDice.disabled}
                accentHex={centerDice.accentHex}
                onRoll={centerDice.onRoll}
                label={centerDice.label}
              />
            </div>
          )}
        </div>

        {/* All Track & Home Stretch Cells */}
        {trackCells}
      </div>
    </div>
  );
};

export const LudoGame: React.FC<LudoGameProps> = ({
  onWin,
  onPlayOnline,
  onBackHome,
}) => {
  const [phase, setPhase] = useState<'SETUP' | 'PLAYING'>('SETUP');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [seats, setSeats] = useState<SeatDraft[]>(() => buildInitialSeats(4));
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const [board, setBoard] = useState<LudoBoardState | null>(null);
  const [diceRolling, setDiceRolling] = useState(false);
  const [stepTokens, setStepTokens] = useState<LudoToken[] | null>(null);
  const [animatingTokenId, setAnimatingTokenId] = useState<string | null>(null);
  const [isStepping, setIsStepping] = useState(false);

  const winReportedRef = useRef(false);
  const animTimersRef = useRef<number[]>([]);

  const clearAnimTimers = () => {
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearAnimTimers();
  }, []);

  const handleSetCount = (count: number) => {
    const clamped = Math.max(2, Math.min(10, count));
    setPlayerCount(clamped);
    setSeats((prev) => {
      if (clamped <= prev.length) return prev.slice(0, clamped);
      const extras = Array.from({ length: clamped - prev.length }, (_, i) => ({
        id: `lp-${prev.length + i + 1}`,
        name: DEFAULT_NAMES[prev.length + i],
        isBot: false,
      }));
      return [...prev, ...extras];
    });
    soundFX.click();
  };

  const startGame = () => {
    clearAnimTimers();
    soundFX.correct();
    winReportedRef.current = false;
    setBoard(createInitialLudoState(seats));
    setDiceRolling(false);
    setStepTokens(null);
    setAnimatingTokenId(null);
    setIsStepping(false);
    setPhase('PLAYING');
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const triggerRoll = () => {
    if (!board || board.hasRolled || board.winnerHouse || diceRolling || isStepping) return;
    soundFX.diceRoll();
    setDiceRolling(true);
    const rolled = Math.floor(Math.random() * 6) + 1;

    const rollTimer = window.setTimeout(() => {
      setDiceRolling(false);
      setBoard((prev) => {
        if (!prev) return prev;
        const next = applyLudoRoll(prev, rolled);
        if (rolled === 6) soundFX.correct();
        return next;
      });
    }, 760);
    animTimersRef.current.push(rollTimer);
  };

  const commitFinalMove = (snapshotBoard: LudoBoardState, tokenId: string) => {
    const prevCaptures = snapshotBoard.participants.reduce((s, p) => s + p.captures, 0);
    const next = applyLudoMove(snapshotBoard, tokenId);
    const nextCaptures = next.participants.reduce((s, p) => s + p.captures, 0);
    const movedToken = next.tokens.find((t) => t.id === tokenId);

    if (next.winnerHouse) {
      soundFX.win();
      if (!winReportedRef.current) {
        winReportedRef.current = true;
        onWin?.();
      }
    } else if (nextCaptures > prevCaptures) {
      soundFX.capture();
    } else if (movedToken?.progress === 56) {
      soundFX.correct();
    }

    setStepTokens(null);
    setAnimatingTokenId(null);
    setIsStepping(false);
    setBoard(next);
  };

  const handleTokenClick = (tokenId: string) => {
    if (!board || !board.hasRolled || board.winnerHouse || diceRolling || isStepping) return;
    const legal = getLegalLudoMoves(board);
    const chosen = legal.find((t) => t.id === tokenId);
    if (!chosen || board.diceValue === null) return;

    const snapshotBoard = board;
    const roll = board.diceValue;
    clearAnimTimers();
    setIsStepping(true);
    setAnimatingTokenId(chosen.id);

    // Case 1: Exiting Home Yard onto start square 0 on rolling 6
    if (chosen.progress === -1) {
      soundFX.pawnExitYard();
      setStepTokens(
        snapshotBoard.tokens.map((t) =>
          t.id === chosen.id ? { ...t, progress: 0 } : t
        )
      );
      const t = window.setTimeout(() => {
        commitFinalMove(snapshotBoard, tokenId);
      }, 240);
      animTimersRef.current.push(t);
      return;
    }

    // Case 2: Walk square-by-square (every single cell!) with distinctive pawn step sound
    const startProg = chosen.progress;
    const stepMs = 160;

    for (let s = 1; s <= roll; s++) {
      const stepTimer = window.setTimeout(() => {
        const curProg = startProg + s;
        setStepTokens(
          snapshotBoard.tokens.map((t) =>
            t.id === chosen.id ? { ...t, progress: curProg } : t
          )
        );
        soundFX.hop(s);
      }, (s - 1) * stepMs);
      animTimersRef.current.push(stepTimer);
    }

    const doneTimer = window.setTimeout(() => {
      commitFinalMove(snapshotBoard, tokenId);
    }, roll * stepMs + 110);
    animTimersRef.current.push(doneTimer);
  };

  // Bot turn automation
  useEffect(() => {
    if (phase !== 'PLAYING' || !board || board.winnerHouse || diceRolling || isStepping) return;
    const current = board.participants[board.turnIndex];
    if (!current?.isBot) return;

    if (!board.hasRolled) {
      const t = window.setTimeout(() => {
        triggerRoll();
      }, 600);
      return () => window.clearTimeout(t);
    } else {
      const legal = getLegalLudoMoves(board);
      if (legal.length > 0) {
        const best = pickBestLudoBotMove(board);
        if (best) {
          const t = window.setTimeout(() => {
            handleTokenClick(best.id);
          }, 500);
          return () => window.clearTimeout(t);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, board, diceRolling, isStepping]);

  // Setup Screen
  if (phase === 'SETUP' || !board) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-4 sm:p-7 space-y-5">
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
                  لودو الأصلية
                </h1>
                <p className="text-[11px] text-rose-700 font-semibold">
                  رمية نرد في نص اللوحة · من 2 إلى 10 لاعبين
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onPlayOnline && (
                <button
                  type="button"
                  onClick={onPlayOnline}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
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

          {/* Exact Player Count Selector 2..10 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-rose-700" />
                <span>حدد عدد اللاعبين (من 2 إلى 10):</span>
              </label>
              <span className="text-sm font-extrabold text-rose-700 tabular-nums">
                {playerCount} لاعبين
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleSetCount(num)}
                  className={`min-h-[42px] rounded-xl font-extrabold text-sm tabular-nums transition-colors ${
                    playerCount === num
                      ? 'bg-rose-700 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>

            {playerCount > 4 && (
              <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                في اللعب من 5 إلى 10 لاعبين: يتم توزيع اللاعبين بالتناوب على البيوت الأربعة الأصلية (الأحمر، الأخضر، الأصفر، الأزرق) ليلعب الجميع معاً!
              </p>
            )}
          </div>

          {/* Player Names & Human/Bot Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {seats.map((seat, idx) => {
              const houses =
                playerCount <= 2
                  ? (['red', 'yellow'] as LudoHouseColor[])
                  : playerCount === 3
                    ? (['red', 'green', 'yellow'] as LudoHouseColor[])
                    : (['red', 'green', 'yellow', 'blue'] as LudoHouseColor[]);
              const color = houses[idx % houses.length];
              const meta = LUDO_HOUSE_META[color];

              return (
                <div
                  key={seat.id}
                  className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <span
                    className={`w-7 h-7 rounded-lg ${meta.bg} text-white text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums`}
                  >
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
                    className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 outline-none focus:border-rose-600"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSeats((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, isBot: !s.isBot } : s))
                      )
                    }
                    title={seat.isBot ? 'ذكاء اصطناعي' : 'لاعب بشري'}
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
              );
            })}
          </div>

          <button
            type="button"
            onClick={startGame}
            className="w-full min-h-[52px] rounded-2xl bg-rose-700 hover:bg-rose-800 text-white font-extrabold text-base inline-flex items-center justify-center gap-2 shadow-lg"
          >
            <Play className="w-5 h-5" />
            <span>ابدأ لعبة لودو الآن</span>
          </button>
        </div>
      </div>
    );
  }

  const currentPlayer = board.participants[board.turnIndex];
  const currentMeta = LUDO_HOUSE_META[currentPlayer.color];
  const legalMoves = getLegalLudoMoves(board);
  const legalIds = new Set(legalMoves.map((t) => t.id));
  const isHumanTurn = !currentPlayer.isBot && !board.winnerHouse;
  const canRollNow = isHumanTurn && !board.hasRolled && !diceRolling && !isStepping;

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-4">
      {/* Mobile-First Ultra-Compact Top Bar */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-lg rounded-2xl px-3 py-2 sm:p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1 shrink-0"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">الرئيسية</span>
          </button>
          <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
            لودو ({board.participants.length} لاعبين)
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              clearAnimTimers();
              setPhase('SETUP');
            }}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>اللاعبين</span>
          </button>
          {onPlayOnline && (
            <button
              type="button"
              onClick={onPlayOnline}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>أونلاين</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'كتم الصوت' : 'تفعيل الصوت'}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Winner Banner */}
      {board.winnerHouse && (
        <div className="bg-amber-400 text-slate-950 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-sm sm:text-lg font-extrabold">{board.statusMessage}</p>
              <p className="text-xs font-semibold">انتهت الجولة بنجاح!</p>
            </div>
          </div>
          <button
            type="button"
            onClick={startGame}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-950 text-white text-xs sm:text-sm font-extrabold"
          >
            جولة جديدة
          </button>
        </div>
      )}

      {/* Main Arena: Mobile-Centered Map with Center Dice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
        <div className="lg:col-span-8 space-y-2.5">
          {/* Active Turn Status Strip right above the board */}
          <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-md rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 max-w-[min(95vw,520px)] mx-auto lg:max-w-none">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-3.5 h-3.5 rounded-full ${currentMeta.bg} shrink-0`} />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  دور: {currentPlayer.name} ({currentMeta.label})
                </p>
                <p className="text-[11px] font-semibold text-slate-600 truncate">
                  {board.statusMessage}
                </p>
              </div>
            </div>

            {!board.winnerHouse && (
              <span
                className={`px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold shrink-0 tabular-nums ${
                  canRollNow
                    ? `${currentMeta.bg} text-white`
                    : isStepping
                      ? 'bg-amber-100 text-amber-900'
                      : board.hasRolled
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-700'
                }`}
              >
                {diceRolling
                  ? 'جاري الرمي...'
                  : isStepping
                    ? 'بتتحرك خطوة بخطوة...'
                    : board.hasRolled
                      ? `الرقم ${board.diceValue} — اختر قطعة`
                      : currentPlayer.isBot
                        ? 'دور الكمبيوتر...'
                        : 'اضغط النرد في نص اللوحة'}
              </span>
            )}
          </div>

          <LudoBoardCanvas
            board={board}
            displayTokens={stepTokens || undefined}
            animatingTokenId={animatingTokenId}
            legalIds={legalIds}
            canInteract={isHumanTurn && board.hasRolled && !diceRolling && !isStepping}
            onTokenClick={handleTokenClick}
            centerDice={{
              value: board.diceValue,
              rolling: diceRolling,
              disabled: !canRollNow,
              accentHex: currentMeta.hex,
              onRoll: triggerRoll,
              label: canRollNow ? 'ارمِ النرد' : 'النرد',
            }}
          />
        </div>

        {/* Compact Players Roster (2-col grid on mobile, clean sidebar on desktop) */}
        <div className="lg:col-span-4 bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-3 sm:p-4 space-y-2 max-w-[min(95vw,520px)] mx-auto w-full lg:max-w-none">
          <p className="text-xs font-extrabold text-slate-500">
            اللاعبون ({board.participants.length})
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2 max-h-[260px] lg:max-h-[440px] overflow-y-auto">
            {board.participants.map((p, idx) => {
              const isTurn = idx === board.turnIndex && !board.winnerHouse;
              const m = LUDO_HOUSE_META[p.color];
              const houseFinished = board.tokens.filter(
                (t) => t.color === p.color && t.progress === 56
              ).length;

              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border transition-colors ${
                    isTurn
                      ? 'border-slate-900 bg-amber-50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className={`w-3 h-3 rounded-full ${m.bg} shrink-0`} />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {p.name}
                    </span>
                    {p.isBot && (
                      <span className="text-[10px] font-bold text-indigo-700 shrink-0">آلي</span>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-600 tabular-nums shrink-0">
                    {houseFinished}/4 · أكل {p.captures}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
