import type {
  LudoBoardState,
  LudoHouseColor,
  LudoParticipant,
  LudoToken,
} from '../types.ts';

export const LUDO_HOUSE_META: Record<
  LudoHouseColor,
  {
    label: string;
    bg: string;
    lightBg: string;
    border: string;
    text: string;
    hex: string;
    startGlobal: number;
  }
> = {
  red: {
    label: 'الأحمر',
    bg: 'bg-rose-600',
    lightBg: 'bg-rose-100',
    border: 'border-rose-700',
    text: 'text-rose-700',
    hex: '#e11d48',
    startGlobal: 0,
  },
  green: {
    label: 'الأخضر',
    bg: 'bg-emerald-600',
    lightBg: 'bg-emerald-100',
    border: 'border-emerald-700',
    text: 'text-emerald-700',
    hex: '#059669',
    startGlobal: 13,
  },
  yellow: {
    label: 'الأصفر',
    bg: 'bg-amber-400',
    lightBg: 'bg-amber-100',
    border: 'border-amber-500',
    text: 'text-amber-700',
    hex: '#f59e0b',
    startGlobal: 26,
  },
  blue: {
    label: 'الأزرق',
    bg: 'bg-sky-600',
    lightBg: 'bg-sky-100',
    border: 'border-sky-700',
    text: 'text-sky-700',
    hex: '#0284c7',
    startGlobal: 39,
  },
};

export const LUDO_OUTER_COORDS: [number, number][] = [
  // Red arm top row (going right): 0..4
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm left col (going up): 5..10
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top center: 11
  [0, 7],
  // Top arm right col (going down): 12..17 (Green start at 13 = [1, 8])
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm top row (going right): 18..23
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right center: 24
  [7, 14],
  // Right arm bottom row (going left): 25..30 (Yellow start at 26 = [8, 13])
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm right col (going down): 31..36
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom center: 37
  [14, 7],
  // Bottom arm left col (going up): 38..43 (Blue start at 39 = [13, 6])
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm bottom row (going left): 44..49
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left center & corner: 50..51
  [7, 0], [6, 0],
];

export const LUDO_HOME_STRETCH_COORDS: Record<LudoHouseColor, [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

export const LUDO_SAFE_GLOBAL_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

export function getActiveHousesForCount(count: number): LudoHouseColor[] {
  if (count <= 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export function createInitialLudoState(
  rawPlayers: { id: string; name: string; isBot?: boolean }[]
): LudoBoardState {
  const clamped = rawPlayers.slice(0, 10);
  const activeHouses = getActiveHousesForCount(clamped.length);

  const participants: LudoParticipant[] = clamped.map((p, idx) => ({
    id: p.id,
    name: p.name.trim() || `لاعب ${idx + 1}`,
    color: activeHouses[idx % activeHouses.length],
    isBot: Boolean(p.isBot),
    captures: 0,
    finishedCount: 0,
  }));

  const tokens: LudoToken[] = [];
  for (const house of activeHouses) {
    for (let t = 0; t < 4; t++) {
      tokens.push({
        id: `${house}-${t}`,
        color: house,
        progress: -1,
      });
    }
  }

  const first = participants[0];
  return {
    participants,
    activeHouses,
    tokens,
    turnIndex: 0,
    diceValue: null,
    hasRolled: false,
    consecutiveSixes: 0,
    winnerHouse: null,
    statusMessage: first
      ? `دور ${first.name} (فريق ${LUDO_HOUSE_META[first.color].label}) — ارمِ النرد!`
      : 'ابدأ اللعب',
  };
}

export function toGlobalTrackIndex(color: LudoHouseColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (LUDO_HOUSE_META[color].startGlobal + progress) % 52;
}

export function getTokenBoardCoord(
  token: LudoToken
): { row: number; col: number } | null {
  if (token.progress < 0 || token.progress >= 56) return null;
  if (token.progress <= 50) {
    const idx = toGlobalTrackIndex(token.color, token.progress)!;
    const [row, col] = LUDO_OUTER_COORDS[idx];
    return { row, col };
  }
  const stretchIdx = token.progress - 51;
  const [row, col] = LUDO_HOME_STRETCH_COORDS[token.color][stretchIdx];
  return { row, col };
}

export function getLegalLudoMoves(state: LudoBoardState): LudoToken[] {
  if (!state.hasRolled || state.diceValue === null || state.winnerHouse) return [];
  const current = state.participants[state.turnIndex];
  if (!current) return [];
  const roll = state.diceValue;

  return state.tokens.filter((t) => {
    if (t.color !== current.color) return false;
    if (t.progress === 56) return false;
    if (t.progress === -1) return roll === 6;
    return t.progress + roll <= 56;
  });
}

export function applyLudoRoll(state: LudoBoardState, rolledValue?: number): LudoBoardState {
  if (state.winnerHouse || state.hasRolled) return state;
  const current = state.participants[state.turnIndex];
  if (!current) return state;

  const roll =
    typeof rolledValue === 'number' && rolledValue >= 1 && rolledValue <= 6
      ? Math.floor(rolledValue)
      : Math.floor(Math.random() * 6) + 1;

  const nextSixes = roll === 6 ? state.consecutiveSixes + 1 : 0;

  if (nextSixes >= 3) {
    const nextIdx = (state.turnIndex + 1) % state.participants.length;
    const nextPlayer = state.participants[nextIdx];
    return {
      ...state,
      diceValue: roll,
      hasRolled: false,
      consecutiveSixes: 0,
      turnIndex: nextIdx,
      lastCaptureInfo: undefined,
      statusMessage: `${current.name} جاب 6 ثلاث مرات متتالية! ينتقل الدور إلى ${nextPlayer.name}`,
    };
  }

  const rolledState: LudoBoardState = {
    ...state,
    diceValue: roll,
    hasRolled: true,
    consecutiveSixes: nextSixes,
    lastCaptureInfo: undefined,
  };

  const legal = getLegalLudoMoves(rolledState);
  if (legal.length === 0) {
    const nextIdx = (state.turnIndex + 1) % state.participants.length;
    const nextPlayer = state.participants[nextIdx];
    return {
      ...rolledState,
      hasRolled: false,
      consecutiveSixes: 0,
      turnIndex: nextIdx,
      statusMessage: `${current.name} رمى ${roll} ولا توجد حركة متاحة — الدور على ${nextPlayer.name}`,
    };
  }

  return {
    ...rolledState,
    statusMessage: `${current.name} رمى ${roll}! اختر قطعة لتحريكها`,
  };
}

export function applyLudoMove(state: LudoBoardState, tokenId: string): LudoBoardState {
  if (!state.hasRolled || state.diceValue === null || state.winnerHouse) return state;
  const current = state.participants[state.turnIndex];
  if (!current) return state;

  const roll = state.diceValue;
  const legal = getLegalLudoMoves(state);
  const chosen = legal.find((t) => t.id === tokenId);
  if (!chosen) return state;

  const nextProgress = chosen.progress === -1 ? 0 : chosen.progress + roll;
  const enteredHome = nextProgress === 56;
  let capturedNames: string[] = [];

  let updatedTokens = state.tokens.map((t) =>
    t.id === chosen.id ? { ...t, progress: nextProgress } : { ...t }
  );

  // Check capture on outer track (progress 0..50) if not a safe square
  if (nextProgress >= 0 && nextProgress <= 50) {
    const landingGlobal = toGlobalTrackIndex(chosen.color, nextProgress)!;
    if (!LUDO_SAFE_GLOBAL_INDICES.has(landingGlobal)) {
      updatedTokens = updatedTokens.map((t) => {
        if (t.color === chosen.color || t.progress < 0 || t.progress > 50) return t;
        const otherGlobal = toGlobalTrackIndex(t.color, t.progress);
        if (otherGlobal === landingGlobal) {
          capturedNames.push(LUDO_HOUSE_META[t.color].label);
          return { ...t, progress: -1 };
        }
        return t;
      });
    }
  }

  const didCapture = capturedNames.length > 0;

  const updatedParticipants = state.participants.map((p, idx) => {
    if (idx !== state.turnIndex) return p;
    return {
      ...p,
      captures: p.captures + capturedNames.length,
      finishedCount: p.finishedCount + (enteredHome ? 1 : 0),
    };
  });

  // Check win condition: all 4 tokens of current house at progress 56
  const houseFinished = updatedTokens
    .filter((t) => t.color === current.color)
    .every((t) => t.progress === 56);

  if (houseFinished) {
    return {
      ...state,
      participants: updatedParticipants,
      tokens: updatedTokens,
      hasRolled: false,
      winnerHouse: current.color,
      lastCaptureInfo: didCapture ? `أكل قطعة ${capturedNames[0]}!` : undefined,
      statusMessage: `مبروك! ${current.name} وفريق ${LUDO_HOUSE_META[current.color].label} فازوا باللعبة!`,
    };
  }

  // Bonus turn on 6, capture, or reaching home center
  const bonusTurn = roll === 6 || didCapture || enteredHome;
  const nextTurnIndex = bonusTurn
    ? state.turnIndex
    : (state.turnIndex + 1) % updatedParticipants.length;
  const nextPlayer = updatedParticipants[nextTurnIndex];

  let msg = '';
  if (enteredHome) {
    msg = `رائع! ${current.name} وصل قطعة للبيت وله رمية إضافية!`;
  } else if (didCapture) {
    msg = `أكلة قوية! ${current.name} رجّع قطعة ${capturedNames[0]} وله رمية إضافية!`;
  } else if (roll === 6) {
    msg = `${current.name} جاب 6 وله رمية إضافية!`;
  } else {
    msg = `الدور الآن على ${nextPlayer.name} (${LUDO_HOUSE_META[nextPlayer.color].label})`;
  }

  return {
    ...state,
    participants: updatedParticipants,
    tokens: updatedTokens,
    turnIndex: nextTurnIndex,
    hasRolled: false,
    consecutiveSixes: bonusTurn ? state.consecutiveSixes : 0,
    lastCaptureInfo: didCapture ? `${current.name} أكل قطعة ${capturedNames[0]}` : undefined,
    statusMessage: msg,
  };
}

export function pickBestLudoBotMove(state: LudoBoardState): LudoToken | null {
  const legal = getLegalLudoMoves(state);
  if (legal.length === 0 || state.diceValue === null) return null;
  const roll = state.diceValue;

  let bestToken = legal[0];
  let bestScore = -999;

  for (const token of legal) {
    let score = 0;
    const nextProg = token.progress === -1 ? 0 : token.progress + roll;
    if (nextProg === 56) score += 120; // finish!
    if (token.progress === -1 && roll === 6) score += 75; // leave yard

    if (nextProg >= 0 && nextProg <= 50) {
      const globalIdx = toGlobalTrackIndex(token.color, nextProg)!;
      if (LUDO_SAFE_GLOBAL_INDICES.has(globalIdx)) {
        score += 45;
      } else {
        const canCapture = state.tokens.some(
          (o) =>
            o.color !== token.color &&
            o.progress >= 0 &&
            o.progress <= 50 &&
            toGlobalTrackIndex(o.color, o.progress) === globalIdx
        );
        if (canCapture) score += 105;
      }
    }

    if (nextProg > 50 && nextProg < 56) {
      score += 55; // safely enter home stretch
    }

    // Slightly prefer advancing tokens further along track, unless leaving a safe spot unnecessarily
    if (token.progress >= 0 && token.progress <= 50) {
      const curGlobal = toGlobalTrackIndex(token.color, token.progress)!;
      if (LUDO_SAFE_GLOBAL_INDICES.has(curGlobal)) score -= 8;
      score += token.progress * 0.4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestToken = token;
    }
  }

  return bestToken;
}
