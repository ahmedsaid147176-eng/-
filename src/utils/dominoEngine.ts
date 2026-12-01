import type {
  DominoBoardState,
  DominoChainItem,
  DominoDeckType,
  DominoPlayerState,
  DominoTile,
  DominoVariant,
} from '../types.ts';

export const DOMINO_VARIANT_META: Record<
  DominoVariant,
  { label: string; shortLabel: string; description: string }
> = {
  draw: {
    label: 'الدومينو العادية (السحب)',
    shortLabel: 'عادية',
    description: 'الطريقة الأصلية: اسحب من السوق لو معندكش ورقة مناسبة، وأول من يخلص ورقه يكسب مجموع ورق الباقيين.',
  },
  american: {
    label: 'الدومينو الأمريكي (الماجينز · مضاعفات 5)',
    shortLabel: 'أمريكي (All 5s)',
    description: 'لو مجموع طرفي السلسلة من مضاعفات الـ 5 (5، 10، 15، 20...) بتاخد النقط فوراً في دورك + نقط نهاية الجولة!',
  },
  block: {
    label: 'الدومينو المقفولة (بلوك · بدون سحب)',
    shortLabel: 'بلوك',
    description: 'تحدي ذكاء بدون سحب من السوق؛ لو معندكش نقلة متاحة تقول "باس"، واللي يخلص أو يحقق أقل مجموع يكسب.',
  },
  egyptian: {
    label: 'الدومينو المصرية (تحدي 101)',
    shortLabel: 'مصري 101',
    description: 'الطريقة المصرية الأصلية باللعب السريع لحد 101 نقطة مع احتساب نقاط القفلة على الخصوم.',
  },
  threes: {
    label: 'تحدي مضاعفات الـ 3 (All Threes)',
    shortLabel: 'مضاعفات 3',
    description: 'نظام حماس إضافي: أي نقلة تخلي مجموع الطرفين يقبل القسمة على 3 بتحسبلك نقاط فوراً!',
  },
};

export const DOMINO_DECK_META: Record<
  DominoDeckType,
  { label: string; maxPip: number; totalTiles: number; maxRecommendedPlayers: number }
> = {
  d6: { label: 'دوبل 6 (28 قطعة)', maxPip: 6, totalTiles: 28, maxRecommendedPlayers: 4 },
  d9: { label: 'دوبل 9 (55 قطعة)', maxPip: 9, totalTiles: 55, maxRecommendedPlayers: 8 },
  d12: { label: 'دوبل 12 (91 قطعة)', maxPip: 12, totalTiles: 91, maxRecommendedPlayers: 10 },
};

export function recommendedDeckForPlayers(count: number): DominoDeckType {
  if (count <= 4) return 'd6';
  if (count <= 8) return 'd9';
  return 'd12';
}

export function tilesPerPlayerForSetup(count: number, deckType: DominoDeckType): number {
  const total = DOMINO_DECK_META[deckType].totalTiles;
  if (count <= 4 && deckType === 'd6') return 7;
  if (count <= 6 && deckType === 'd6') return 4;
  if (count * 7 <= total - 5) return 7;
  if (count * 6 <= total - 4) return 6;
  if (count * 5 <= total - 2) return 5;
  return Math.max(3, Math.floor((total - 2) / count));
}

export function createDominoDeck(deckType: DominoDeckType): DominoTile[] {
  const maxPip = DOMINO_DECK_META[deckType].maxPip;
  const tiles: DominoTile[] = [];
  for (let i = 0; i <= maxPip; i++) {
    for (let j = i; j <= maxPip; j++) {
      tiles.push({ id: `dom-${i}-${j}`, a: i, b: j });
    }
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

export interface DominoEngineData {
  state: DominoBoardState;
  hands: Record<string, DominoTile[]>;
  boneyard: DominoTile[];
}

export function getChainOpenEnds(chain: DominoChainItem[]): {
  leftPip: number | null;
  rightPip: number | null;
  openSum: number;
} {
  if (chain.length === 0) {
    return { leftPip: null, rightPip: null, openSum: 0 };
  }
  const first = chain[0];
  const last = chain[chain.length - 1];
  const leftPip = first.left;
  const rightPip = last.right;

  if (chain.length === 1) {
    const sum = first.left + first.right;
    return { leftPip, rightPip, openSum: sum };
  }

  // Standard American Dominoes rule: exposed double at either end counts BOTH its halves
  const leftContribution = first.isDouble ? first.left * 2 : first.left;
  const rightContribution = last.isDouble ? last.right * 2 : last.right;

  return {
    leftPip,
    rightPip,
    openSum: leftContribution + rightContribution,
  };
}

export function canPlayTileOnSide(
  tile: DominoTile,
  chain: DominoChainItem[],
  side: 'left' | 'right'
): boolean {
  if (chain.length === 0) return true;
  const { leftPip, rightPip } = getChainOpenEnds(chain);
  const target = side === 'left' ? leftPip : rightPip;
  return tile.a === target || tile.b === target;
}

export function getPlayableSides(
  tile: DominoTile,
  chain: DominoChainItem[]
): ('left' | 'right')[] {
  if (chain.length === 0) return ['right'];
  const sides: ('left' | 'right')[] = [];
  if (canPlayTileOnSide(tile, chain, 'left')) sides.push('left');
  if (canPlayTileOnSide(tile, chain, 'right')) sides.push('right');
  return sides;
}

export function hasPlayableTile(hand: DominoTile[], chain: DominoChainItem[]): boolean {
  return hand.some((t) => getPlayableSides(t, chain).length > 0);
}

export function sumHandPips(hand: DominoTile[]): number {
  return hand.reduce((acc, t) => acc + t.a + t.b, 0);
}

function buildHandCounts(hands: Record<string, DominoTile[]>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [pid, list] of Object.entries(hands)) {
    counts[pid] = list.length;
  }
  return counts;
}

function findStartingPlayerIndex(
  players: DominoPlayerState[],
  hands: Record<string, DominoTile[]>
): number {
  let bestPlayerIdx = 0;
  let bestDouble = -1;
  let bestSingle = -1;

  players.forEach((p, idx) => {
    for (const tile of hands[p.id] || []) {
      if (tile.a === tile.b && tile.a > bestDouble) {
        bestDouble = tile.a;
        bestPlayerIdx = idx;
      }
    }
  });

  if (bestDouble >= 0) return bestPlayerIdx;

  players.forEach((p, idx) => {
    for (const tile of hands[p.id] || []) {
      const sum = tile.a + tile.b;
      if (sum > bestSingle) {
        bestSingle = sum;
        bestPlayerIdx = idx;
      }
    }
  });

  return bestPlayerIdx;
}

export function createDominoRound(
  players: { id: string; name: string; isBot?: boolean; score?: number }[],
  variant: DominoVariant,
  deckType: DominoDeckType,
  targetScore?: number,
  roundNumber = 1
): DominoEngineData {
  const clamped = players.slice(0, 10);
  const deck = createDominoDeck(deckType);
  const perPlayer = tilesPerPlayerForSetup(clamped.length, deckType);

  const playerStates: DominoPlayerState[] = clamped.map((p, idx) => ({
    id: p.id,
    name: p.name.trim() || `لاعب ${idx + 1}`,
    isBot: Boolean(p.isBot),
    score: p.score ?? 0,
  }));

  const hands: Record<string, DominoTile[]> = {};
  let cursor = 0;
  for (const p of playerStates) {
    hands[p.id] = deck.slice(cursor, cursor + perPlayer);
    cursor += perPlayer;
  }

  // Block mode leaves unused tiles out; Draw/American/Egyptian/Threes use remaining as Boneyard
  const boneyard = variant === 'block' ? [] : deck.slice(cursor);
  const starterIdx = findStartingPlayerIndex(playerStates, hands);
  const starter = playerStates[starterIdx];
  const resolvedTarget =
    targetScore ?? (variant === 'egyptian' ? 101 : variant === 'american' ? 150 : 100);

  return {
    hands,
    boneyard,
    state: {
      variant,
      deckType,
      targetScore: resolvedTarget,
      players: playerStates,
      chain: [],
      boneyardCount: boneyard.length,
      handCounts: buildHandCounts(hands),
      turnIndex: starterIdx,
      consecutivePasses: 0,
      roundNumber,
      roundWinnerId: null,
      roundEndReason: '',
      matchWinnerId: null,
      statusMessage: `الجولة ${roundNumber}: يبدأ ${starter?.name || 'اللاعب 1'} اللعب`,
      lastPointsScored: 0,
    },
  };
}

function finalizeDominoRound(
  data: DominoEngineData,
  winnerId: string,
  reason: string
): DominoEngineData {
  const { state, hands } = data;
  let totalOtherPips = 0;
  for (const p of state.players) {
    if (p.id !== winnerId) {
      totalOtherPips += sumHandPips(hands[p.id] || []);
    }
  }

  const awardedPoints =
    state.variant === 'american'
      ? Math.round(totalOtherPips / 5) * 5
      : state.variant === 'threes'
        ? Math.round(totalOtherPips / 3) * 3
        : totalOtherPips;

  const updatedPlayers = state.players.map((p) =>
    p.id === winnerId ? { ...p, score: p.score + awardedPoints } : p
  );

  const winner = updatedPlayers.find((p) => p.id === winnerId)!;
  const matchWon = winner.score >= state.targetScore;

  return {
    ...data,
    state: {
      ...state,
      players: updatedPlayers,
      handCounts: buildHandCounts(hands),
      boneyardCount: data.boneyard.length,
      roundWinnerId: winnerId,
      roundEndReason: reason,
      matchWinnerId: matchWon ? winnerId : null,
      lastPointsScored: awardedPoints,
      statusMessage: matchWon
        ? `مبروك! ${winner.name} فاز بالمباراة بمجموع ${winner.score} نقطة!`
        : `${reason} — فاز ${winner.name} وحصل على +${awardedPoints} نقطة!`,
    },
  };
}

export function playDominoTile(
  data: DominoEngineData,
  playerId: string,
  tileId: string,
  side: 'left' | 'right'
): DominoEngineData {
  const { state, hands } = data;
  if (state.roundWinnerId) return data;

  const activePlayer = state.players[state.turnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return data;

  const playerHand = hands[playerId] || [];
  const tile = playerHand.find((t) => t.id === tileId);
  if (!tile) return data;

  const nextHands: Record<string, DominoTile[]> = {
    ...hands,
    [playerId]: playerHand.filter((t) => t.id !== tileId),
  };

  let nextChain: DominoChainItem[];
  const isDouble = tile.a === tile.b;

  if (state.chain.length === 0) {
    nextChain = [{ id: tile.id, left: tile.a, right: tile.b, isDouble }];
  } else {
    const { leftPip, rightPip } = getChainOpenEnds(state.chain);
    if (side === 'left') {
      if (tile.a !== leftPip && tile.b !== leftPip) return data;
      const oriented: DominoChainItem =
        tile.b === leftPip
          ? { id: tile.id, left: tile.a, right: tile.b, isDouble }
          : { id: tile.id, left: tile.b, right: tile.a, isDouble };
      nextChain = [oriented, ...state.chain];
    } else {
      if (tile.a !== rightPip && tile.b !== rightPip) return data;
      const oriented: DominoChainItem =
        tile.a === rightPip
          ? { id: tile.id, left: tile.a, right: tile.b, isDouble }
          : { id: tile.id, left: tile.b, right: tile.a, isDouble };
      nextChain = [...state.chain, oriented];
    }
  }

  // Immediate scoring for American (All Fives) and Threes (All Threes)
  let instantPts = 0;
  const { openSum } = getChainOpenEnds(nextChain);
  if (state.variant === 'american' && openSum > 0 && openSum % 5 === 0) {
    instantPts = openSum;
  } else if (state.variant === 'threes' && openSum > 0 && openSum % 3 === 0) {
    instantPts = openSum;
  }

  const playersWithInstant = state.players.map((p) =>
    p.id === playerId && instantPts > 0 ? { ...p, score: p.score + instantPts } : p
  );

  // Check if player hit target score mid-round (classic All Fives instant win)
  const updatedActive = playersWithInstant[state.turnIndex];
  if (instantPts > 0 && updatedActive.score >= state.targetScore) {
    return {
      ...data,
      hands: nextHands,
      state: {
        ...state,
        players: playersWithInstant,
        chain: nextChain,
        handCounts: buildHandCounts(nextHands),
        roundWinnerId: playerId,
        roundEndReason: `وصول لهدف ${state.targetScore} نقطة!`,
        matchWinnerId: playerId,
        lastPointsScored: instantPts,
        statusMessage: `مبروك! ${updatedActive.name} سجل +${instantPts} وحسم المباراة (${updatedActive.score} نقطة)!`,
      },
    };
  }

  // Check if player emptied hand ("Domino!")
  if (nextHands[playerId].length === 0) {
    const intermediate: DominoEngineData = {
      ...data,
      hands: nextHands,
      state: {
        ...state,
        players: playersWithInstant,
        chain: nextChain,
        handCounts: buildHandCounts(nextHands),
        consecutivePasses: 0,
      },
    };
    return finalizeDominoRound(intermediate, playerId, `دومينو! خلّص ${activePlayer.name} كل ورقه`);
  }

  const nextIdx = (state.turnIndex + 1) % playersWithInstant.length;
  const nextPlayer = playersWithInstant[nextIdx];

  return {
    ...data,
    hands: nextHands,
    state: {
      ...state,
      players: playersWithInstant,
      chain: nextChain,
      handCounts: buildHandCounts(nextHands),
      turnIndex: nextIdx,
      consecutivePasses: 0,
      lastPointsScored: instantPts,
      statusMessage:
        instantPts > 0
          ? `${activePlayer.name} عمل ${instantPts} نقطة! الدور على ${nextPlayer.name}`
          : `لعب ${activePlayer.name} [${tile.a}|${tile.b}] — الدور على ${nextPlayer.name}`,
    },
  };
}

export function drawFromBoneyard(data: DominoEngineData, playerId: string): DominoEngineData {
  const { state, hands, boneyard } = data;
  if (state.roundWinnerId || state.variant === 'block' || boneyard.length === 0) return data;
  const activePlayer = state.players[state.turnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return data;

  const drawn = boneyard[0];
  const remainingBoneyard = boneyard.slice(1);
  const nextHands: Record<string, DominoTile[]> = {
    ...hands,
    [playerId]: [...(hands[playerId] || []), drawn],
  };

  return {
    hands: nextHands,
    boneyard: remainingBoneyard,
    state: {
      ...state,
      boneyardCount: remainingBoneyard.length,
      handCounts: buildHandCounts(nextHands),
      lastPointsScored: 0,
      statusMessage: `${activePlayer.name} سحب قطعة من السوق (${remainingBoneyard.length} متبقي)`,
    },
  };
}

export function passDominoTurn(data: DominoEngineData, playerId: string): DominoEngineData {
  const { state, hands, boneyard } = data;
  if (state.roundWinnerId) return data;
  const activePlayer = state.players[state.turnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return data;

  // In non-block modes, disallow pass if boneyard still has tiles and player has no move
  if (hasPlayableTile(hands[playerId] || [], state.chain)) return data;
  if (state.variant !== 'block' && boneyard.length > 0) return data;

  const nextPasses = state.consecutivePasses + 1;
  if (nextPasses >= state.players.length) {
    // Everyone passed -> Blocked ("قفلة")! Lowest pip sum wins!
    let bestId = state.players[0].id;
    let lowestSum = Infinity;
    for (const p of state.players) {
      const s = sumHandPips(hands[p.id] || []);
      if (s < lowestSum) {
        lowestSum = s;
        bestId = p.id;
      }
    }
    const winner = state.players.find((p) => p.id === bestId)!;
    return finalizeDominoRound(
      data,
      bestId,
      `قفلة! الكل عمل باس وأقل ورق مع ${winner.name} (${lowestSum} نقطة)`
    );
  }

  const nextIdx = (state.turnIndex + 1) % state.players.length;
  const nextPlayer = state.players[nextIdx];
  return {
    ...data,
    state: {
      ...state,
      turnIndex: nextIdx,
      consecutivePasses: nextPasses,
      lastPointsScored: 0,
      statusMessage: `${activePlayer.name} عمل باس — الدور على ${nextPlayer.name}`,
    },
  };
}

export function pickBestDominoBotAction(
  data: DominoEngineData,
  botId: string
): { action: 'play'; tileId: string; side: 'left' | 'right' } | { action: 'draw' } | { action: 'pass' } {
  const { state, hands, boneyard } = data;
  const hand = hands[botId] || [];
  let bestMove: { tileId: string; side: 'left' | 'right'; score: number } | null = null;

  for (const tile of hand) {
    const sides = getPlayableSides(tile, state.chain);
    for (const side of sides) {
      let score = tile.a + tile.b; // shed heavy pips first
      if (tile.a === tile.b) score += 8;

      if (state.variant === 'american' || state.variant === 'threes') {
        const simulated = playDominoTile(data, botId, tile.id, side);
        const pts = simulated.state.lastPointsScored;
        if (pts > 0) score += pts * 10;
      }

      if (!bestMove || score > bestMove.score) {
        bestMove = { tileId: tile.id, side, score };
      }
    }
  }

  if (bestMove) {
    return { action: 'play', tileId: bestMove.tileId, side: bestMove.side };
  }
  if (state.variant !== 'block' && boneyard.length > 0) {
    return { action: 'draw' };
  }
  return { action: 'pass' };
}
