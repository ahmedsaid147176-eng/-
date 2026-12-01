import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { TRIVIA_QUESTIONS, shuffleTriviaOptions } from './src/data/triviaQuestions.ts';
import { FAMILY_QUESTIONS } from './src/data/familyQuestions.ts';
import { EGYPTIAN_MOVIES, normalizeMovieTitle } from './src/data/egyptianMovies.ts';
import {
  ARABIC_LETTERS,
  BUS_CATEGORIES,
  validateBusAnswer,
} from './src/data/busCompleteData.ts';
import {
  applyLudoMove,
  applyLudoRoll,
  createInitialLudoState,
  getLegalLudoMoves,
  pickBestLudoBotMove,
} from './src/utils/ludoEngine.ts';
import {
  createDominoRound,
  drawFromBoneyard,
  passDominoTurn,
  pickBestDominoBotAction,
  playDominoTile,
  recommendedDeckForPlayers,
} from './src/utils/dominoEngine.ts';
import type { DominoEngineData } from './src/utils/dominoEngine.ts';
import type {
  AppSettings,
  BusSubmissionResult,
  DominoVariant,
  EgyptianMovie,
  FamilyQuestion,
  LudoBoardState,
  OnlinePlayer,
  OnlineRoomState,
  PlayableGameId,
  TriviaQuestion,
} from './src/types.ts';

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const MUSIC_DIR = path.resolve(DATA_DIR, 'music');
const MOVIE_IMG_DIR = path.resolve(DATA_DIR, 'movie-images');
const STORE_PATH = path.resolve(DATA_DIR, 'app-state.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface AdminCredentialRecord {
  username: string;
  salt: string;
  hash: string;
}

interface PersistedState {
  adminCreds: AdminCredentialRecord | null;
  trivia: TriviaQuestion[];
  family: FamilyQuestion[];
  movies: EgyptianMovie[];
  settings: AppSettings;
  uploadedMusicFilename?: string;
}

const DEFAULT_SETTINGS: AppSettings = {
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
};

function sanitizeAudioUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/music/file')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/api/movies/image/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function loadPersistedState(): PersistedState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MUSIC_DIR)) {
    fs.mkdirSync(MUSIC_DIR, { recursive: true });
  }
  if (!fs.existsSync(MOVIE_IMG_DIR)) {
    fs.mkdirSync(MOVIE_IMG_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const rawMusic = parsed.settings?.backgroundMusic;
      const seedImgMap = new Map(EGYPTIAN_MOVIES.map((m) => [m.id, m.imageUrl]));

      const mergeById = <T extends { id: string }>(existing: T[] | undefined, defaults: T[]): T[] => {
        if (!Array.isArray(existing) || existing.length === 0) return [...defaults];
        const existingIds = new Set(existing.map((item) => item.id));
        const missing = defaults.filter((item) => !existingIds.has(item.id));
        return [...existing, ...missing];
      };

      const loadedMovies = mergeById(parsed.movies, EGYPTIAN_MOVIES).map((m) =>
        !m.imageUrl && seedImgMap.get(m.id) ? { ...m, imageUrl: seedImgMap.get(m.id) } : m
      );

      return {
        adminCreds: parsed.adminCreds ?? null,
        trivia: mergeById(parsed.trivia, TRIVIA_QUESTIONS),
        family: mergeById(parsed.family, FAMILY_QUESTIONS),
        movies: loadedMovies,
        uploadedMusicFilename:
          typeof parsed.uploadedMusicFilename === 'string' ? parsed.uploadedMusicFilename : undefined,
        settings: parsed.settings
          ? {
              announcement: String(parsed.settings.announcement ?? ''),
              enabledGames: { ...DEFAULT_SETTINGS.enabledGames, ...(parsed.settings.enabledGames || {}) },
              backgroundMusic: {
                enabled: Boolean(rawMusic?.enabled),
                title: typeof rawMusic?.title === 'string' ? rawMusic.title.slice(0, 80) : '',
                url: sanitizeAudioUrl(rawMusic?.url),
                isUploadedFile: Boolean(rawMusic?.isUploadedFile),
                volume:
                  typeof rawMusic?.volume === 'number'
                    ? Math.min(1, Math.max(0.05, rawMusic.volume))
                    : 0.45,
              },
            }
          : { ...DEFAULT_SETTINGS },
      };
    } catch {
      // Fallback to fresh seed
    }
  }
  const initial: PersistedState = {
    adminCreds: null,
    trivia: [...TRIVIA_QUESTIONS],
    family: [...FAMILY_QUESTIONS],
    movies: [...EGYPTIAN_MOVIES],
    settings: { ...DEFAULT_SETTINGS },
  };
  savePersistedState(initial);
  return initial;
}

function savePersistedState(state: PersistedState): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

const appState = loadPersistedState();

// --- Secure Admin Auth Helpers ---
function safeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, record: AdminCredentialRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signAdminToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqualString(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: 'غير مصرح بالدخول. يرجى تسجيل الدخول للإدارة.' });
    return;
  }
  next();
}

// --- Real-Time Multiplayer Rooms ---
interface RoomInternal extends OnlineRoomState {
  sockets: Map<string, WebSocket>;
  busTimer?: NodeJS.Timeout;
  botTimer?: NodeJS.Timeout;
  usedTriviaIds: Set<string>;
  usedFamilyIds: Set<string>;
  usedMovieIds: Set<string>;
  usedBusLetters: Set<string>;
  dominoEngine?: DominoEngineData;
  createdAt: number;
}

const rooms = new Map<string, RoomInternal>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(Math.floor(10000 + Math.random() * 90000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-5);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizeRoomState(room: RoomInternal, forPlayerId?: string): OnlineRoomState {
  let dominoView = room.dominoState;
  if (room.dominoEngine && room.game === 'domino') {
    dominoView = {
      ...room.dominoEngine.state,
      myHand: forPlayerId ? room.dominoEngine.hands[forPlayerId] || [] : [],
    };
  }

  return {
    code: room.code,
    game: room.game,
    hostId: room.hostId,
    maxPlayers: room.maxPlayers,
    players: room.players,
    roundIndex: room.roundIndex,
    phase: room.phase,
    triviaQuestion: room.triviaQuestion,
    triviaRevealed: room.triviaRevealed,
    triviaAnswers: room.triviaAnswers,
    familyCard: room.familyCard,
    familyTurnPlayerId: room.familyTurnPlayerId,
    familyLikes: room.familyLikes,
    busLetter: room.busLetter,
    busCategories: room.busCategories,
    busEndTime: room.busEndTime,
    busStoppedBy: room.busStoppedBy,
    busSubmissions: room.phase === 'REVEAL' ? room.busSubmissions : undefined,
    busEvaluated: room.busEvaluated,
    movieItem: room.movieItem,
    movieChoices: room.movieChoices,
    movieRevealed: room.movieRevealed,
    movieGuesses: room.movieGuesses,
    ludoState: room.ludoState,
    dominoVariant: room.dominoVariant || 'draw',
    dominoState: dominoView,
  };
}

function broadcastRoom(room: RoomInternal): void {
  for (const [pid, ws] of room.sockets.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'room:state', state: sanitizeRoomState(room, pid) }));
    }
  }
}

function pickNextTrivia(room: RoomInternal): TriviaQuestion {
  let pool = appState.trivia.filter((q) => !room.usedTriviaIds.has(q.id));
  if (pool.length === 0) {
    room.usedTriviaIds.clear();
    pool = appState.trivia;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  room.usedTriviaIds.add(picked.id);
  return shuffleTriviaOptions(picked);
}

function pickNextFamily(room: RoomInternal): FamilyQuestion {
  let pool = appState.family.filter((q) => !room.usedFamilyIds.has(q.id));
  if (pool.length === 0) {
    room.usedFamilyIds.clear();
    pool = appState.family;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  room.usedFamilyIds.add(picked.id);
  return picked;
}

function pickNextMovie(room: RoomInternal): EgyptianMovie {
  let pool = appState.movies.filter((m) => !room.usedMovieIds.has(m.id));
  if (pool.length === 0) {
    room.usedMovieIds.clear();
    pool = appState.movies;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  room.usedMovieIds.add(picked.id);
  return picked;
}

function pickNextBusLetter(room: RoomInternal): string {
  let pool = ARABIC_LETTERS.filter((l) => !room.usedBusLetters.has(l));
  if (pool.length === 0) {
    room.usedBusLetters.clear();
    pool = ARABIC_LETTERS;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  room.usedBusLetters.add(picked);
  return picked;
}

function stopAndScoreBusRound(room: RoomInternal, stoppedByName: string): void {
  if (room.phase !== 'PLAYING' || room.game !== 'bus') return;
  if (room.busTimer) {
    clearTimeout(room.busTimer);
    room.busTimer = undefined;
  }
  room.phase = 'REVEAL';
  room.busStoppedBy = stoppedByName;

  const letter = room.busLetter || 'أ';
  const cats = room.busCategories || BUS_CATEGORIES.filter((c) => c.defaultEnabled);
  const submissions = room.busSubmissions || {};
  const evaluated: Record<string, Record<string, BusSubmissionResult>> = {};

  // Normalize words to detect duplicates across players
  const normalizeWord = (w: string) =>
    w
      .trim()
      .replace(/[أإآا]/g, 'ا')
      .replace(/[ةه]/g, 'ه')
      .replace(/[ىي]/g, 'ي');

  const wordCountsByCat: Record<string, Record<string, number>> = {};
  for (const cat of cats) {
    wordCountsByCat[cat.key] = {};
    for (const player of room.players) {
      const rawWord = (submissions[player.id]?.[cat.key] || '').trim();
      const check = validateBusAnswer(rawWord, letter, cat.key);
      if (check.valid) {
        const nw = normalizeWord(rawWord);
        wordCountsByCat[cat.key][nw] = (wordCountsByCat[cat.key][nw] || 0) + 1;
      }
    }
  }

  for (const player of room.players) {
    evaluated[player.id] = {};
    let roundPoints = 0;
    for (const cat of cats) {
      const rawWord = (submissions[player.id]?.[cat.key] || '').trim();
      const check = validateBusAnswer(rawWord, letter, cat.key);
      if (!check.valid) {
        evaluated[player.id][cat.key] = {
          word: rawWord,
          points: 0,
          valid: false,
          note: check.note,
        };
      } else {
        const nw = normalizeWord(rawWord);
        const dupCount = wordCountsByCat[cat.key][nw] || 1;
        const pts = dupCount > 1 ? 5 : 10;
        roundPoints += pts;
        evaluated[player.id][cat.key] = {
          word: rawWord,
          points: pts,
          valid: true,
          note: dupCount > 1 ? 'إجابة متشابهة (5 نقاط)' : 'إجابة مميزة (10 نقاط)',
        };
      }
    }
    player.score += roundPoints;
  }

  room.busEvaluated = evaluated;
  broadcastRoom(room);
}

function startRoundForRoom(room: RoomInternal): void {
  if (room.busTimer) {
    clearTimeout(room.busTimer);
    room.busTimer = undefined;
  }

  room.roundIndex += 1;
  room.phase = 'PLAYING';
  for (const p of room.players) {
    p.answeredCurrent = false;
  }

  if (room.game === 'trivia') {
    room.triviaQuestion = pickNextTrivia(room);
    room.triviaRevealed = false;
    room.triviaAnswers = {};
  } else if (room.game === 'family') {
    room.familyCard = pickNextFamily(room);
    room.familyLikes = [];
    if (room.players.length > 0) {
      const currentIdx = room.players.findIndex((p) => p.id === room.familyTurnPlayerId);
      const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % room.players.length;
      room.familyTurnPlayerId = room.players[nextIdx].id;
    }
  } else if (room.game === 'bus') {
    room.busLetter = pickNextBusLetter(room);
    room.busCategories = BUS_CATEGORIES.filter((c) => c.defaultEnabled);
    room.busSubmissions = {};
    room.busEvaluated = undefined;
    room.busStoppedBy = undefined;
    const durationMs = 90 * 1000;
    room.busEndTime = Date.now() + durationMs;
    room.busTimer = setTimeout(() => {
      stopAndScoreBusRound(room, 'انتهاء الوقت');
    }, durationMs);
  } else if (room.game === 'movies') {
    const movie = pickNextMovie(room);
    room.movieItem = movie;
    room.movieChoices = shuffle([movie.title, ...movie.distractors]);
    room.movieRevealed = false;
    room.movieGuesses = {};
  } else if (room.game === 'ludo') {
    const seated = room.players.slice(0, 10).map((p) => ({
      id: p.id,
      name: p.name,
      isBot: false,
    }));
    if (seated.length === 1) {
      seated.push({ id: 'ludo-bot-1', name: 'كمبيوتر', isBot: true });
    }
    const ludoBoard: LudoBoardState = createInitialLudoState(seated);
    room.ludoState = ludoBoard;
  } else if (room.game === 'domino') {
    const seated = room.players.slice(0, 10).map((p) => ({
      id: p.id,
      name: p.name,
      isBot: false,
      score: room.dominoEngine?.state.players.find((dp) => dp.id === p.id)?.score ?? 0,
    }));
    if (seated.length === 1) {
      seated.push({
        id: 'domino-bot-1',
        name: 'كمبيوتر',
        isBot: true,
        score: room.dominoEngine?.state.players.find((dp) => dp.id === 'domino-bot-1')?.score ?? 0,
      });
    }
    const variant: DominoVariant = room.dominoVariant || 'draw';
    const deckType = recommendedDeckForPlayers(seated.length);
    const prevRound = room.dominoEngine?.state.matchWinnerId
      ? 1
      : (room.dominoEngine?.state.roundNumber || 0) + 1;
    const resetScores = Boolean(room.dominoEngine?.state.matchWinnerId);
    const engine = createDominoRound(
      resetScores ? seated.map((s) => ({ ...s, score: 0 })) : seated,
      variant,
      deckType,
      undefined,
      prevRound
    );
    room.dominoEngine = engine;
    room.dominoState = engine.state;
  }

  broadcastRoom(room);
  scheduleBotStepForRoom(room);
}

function scheduleBotStepForRoom(room: RoomInternal): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = undefined;
  }
  if (room.phase !== 'PLAYING') return;

  if (room.game === 'ludo' && room.ludoState && !room.ludoState.winnerHouse) {
    const current = room.ludoState.participants[room.ludoState.turnIndex];
    if (!current?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.game !== 'ludo' || !room.ludoState || room.ludoState.winnerHouse) return;
      const cur = room.ludoState.participants[room.ludoState.turnIndex];
      if (!cur?.isBot) return;

      if (!room.ludoState.hasRolled) {
        room.ludoState = applyLudoRoll(room.ludoState);
        broadcastRoom(room);
        scheduleBotStepForRoom(room);
      } else {
        const legal = getLegalLudoMoves(room.ludoState);
        const choice = pickBestLudoBotMove(room.ludoState) || legal[0];
        if (choice) {
          room.ludoState = applyLudoMove(room.ludoState, choice.id);
          broadcastRoom(room);
          scheduleBotStepForRoom(room);
        }
      }
    }, 650);
    return;
  }

  if (room.game === 'domino' && room.dominoEngine && !room.dominoEngine.state.roundWinnerId) {
    const state = room.dominoEngine.state;
    const current = state.players[state.turnIndex];
    if (!current?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (
        !rooms.has(room.code) ||
        room.game !== 'domino' ||
        !room.dominoEngine ||
        room.dominoEngine.state.roundWinnerId
      ) {
        return;
      }
      const cur = room.dominoEngine.state.players[room.dominoEngine.state.turnIndex];
      if (!cur?.isBot) return;

      const action = pickBestDominoBotAction(room.dominoEngine, cur.id);
      let nextEngine = room.dominoEngine;
      if (action.action === 'play') {
        nextEngine = playDominoTile(room.dominoEngine, cur.id, action.tileId, action.side);
      } else if (action.action === 'draw') {
        nextEngine = drawFromBoneyard(room.dominoEngine, cur.id);
      } else {
        nextEngine = passDominoTurn(room.dominoEngine, cur.id);
      }
      if (nextEngine !== room.dominoEngine) {
        room.dominoEngine = nextEngine;
        room.dominoState = nextEngine.state;
        broadcastRoom(room);
        scheduleBotStepForRoom(room);
      }
    }, 700);
  }
}

// --- Express App Setup ---
const app = express();
app.use(express.json({ limit: '1mb' }));

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Public live content + settings
app.get('/api/content', (_req, res) => {
  res.json({
    trivia: appState.trivia,
    family: appState.family,
    movies: appState.movies,
    settings: appState.settings,
  });
});

// Create Online Room
app.post('/api/rooms', (req, res) => {
  const hostName = typeof req.body?.hostName === 'string' ? req.body.hostName.trim().slice(0, 24) : '';
  const game = req.body?.game as PlayableGameId;
  const rawMax = Number(req.body?.maxPlayers);
  const maxPlayers = Number.isFinite(rawMax) ? Math.max(2, Math.min(10, Math.floor(rawMax))) : 10;
  const validGames: PlayableGameId[] = ['trivia', 'family', 'bus', 'movies', 'ludo', 'domino'];

  if (!hostName) {
    res.status(400).json({ error: 'يرجى كتابة اسمك لإنشاء الغرفة' });
    return;
  }
  const selectedGame: PlayableGameId = validGames.includes(game) ? game : 'family';
  if (!appState.settings.enabledGames[selectedGame]) {
    res.status(403).json({ error: 'هذه اللعبة متوقفة مؤقتاً من الإدارة' });
    return;
  }
  if (rooms.size >= 500) {
    res.status(503).json({ error: 'السيرفر مزدحم حالياً، يرجى المحاولة بعد قليل' });
    return;
  }

  const code = generateRoomCode();
  const hostId = `pl-${crypto.randomBytes(6).toString('hex')}`;
  const hostPlayer: OnlinePlayer = {
    id: hostId,
    name: hostName,
    score: 0,
    isHost: true,
    connected: false,
  };

  const room: RoomInternal = {
    code,
    game: selectedGame,
    hostId,
    maxPlayers,
    players: [hostPlayer],
    roundIndex: 0,
    phase: 'LOBBY',
    sockets: new Map(),
    usedTriviaIds: new Set(),
    usedFamilyIds: new Set(),
    usedMovieIds: new Set(),
    usedBusLetters: new Set(),
    dominoVariant: 'draw',
    createdAt: Date.now(),
  };

  rooms.set(code, room);
  res.json({ code, playerId: hostId, state: sanitizeRoomState(room, hostId) });
});

// Join check / pre-register player
app.post('/api/rooms/:code/join', (req, res) => {
  const code = String(req.params.code || '').trim();
  const playerName =
    typeof req.body?.playerName === 'string' ? req.body.playerName.trim().slice(0, 24) : '';
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'كود الغرفة غير صحيح أو انتهت الغرفة' });
    return;
  }
  if (!playerName) {
    res.status(400).json({ error: 'يرجى كتابة اسمك للانضمام' });
    return;
  }
  if (room.players.length >= room.maxPlayers) {
    res.status(403).json({ error: `الغرفة مكتملة (الحد الأقصى ${room.maxPlayers} لاعبين)` });
    return;
  }

  const playerId = `pl-${crypto.randomBytes(6).toString('hex')}`;
  room.players.push({
    id: playerId,
    name: playerName,
    score: 0,
    isHost: false,
    connected: false,
  });
  broadcastRoom(room);
  res.json({ code, playerId, state: sanitizeRoomState(room, playerId) });
});

// --- Admin Auth Endpoints ---
app.get('/api/admin/status', (req, res) => {
  const token = extractBearerToken(req);
  const authenticated = token ? verifyAdminToken(token) : false;
  res.json({
    configuredByEnv: isEnvAdminConfigured(),
    claimed: Boolean(appState.adminCreds),
    authenticated,
  });
});

app.post('/api/admin/claim', (req, res) => {
  if (isEnvAdminConfigured() || appState.adminCreds) {
    res.status(403).json({ error: 'حساب الإدارة مفعّل بالفعل. استخدم نموذج تسجيل الدخول.' });
    return;
  }
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username.length < 3 || password.length < 4) {
    res.status(400).json({ error: 'اسم المستخدم 3 أحرف على الأقل وكلمة المرور 4 أحرف على الأقل' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  appState.adminCreds = {
    username,
    salt,
    hash: hashPassword(password, salt),
  };
  savePersistedState(appState);

  const token = signAdminToken(username);
  res.json({ token, username });
});

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

app.post('/api/admin/login', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkLoginRateLimit(clientIp)) {
    res.status(429).json({ error: 'محاولات دخول كثيرة. انتظر عدة دقائق ثم حاول مجدداً.' });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'أدخل اسم المستخدم وكلمة المرور' });
    return;
  }

  if (isEnvAdminConfigured()) {
    const envUser = process.env.ADMIN_USERNAME!.trim();
    const envPass = process.env.ADMIN_PASSWORD!.trim();
    if (safeEqualString(username, envUser) && safeEqualString(password, envPass)) {
      loginAttempts.delete(clientIp);
      res.json({ token: signAdminToken(username), username });
      return;
    }
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    return;
  }

  if (!appState.adminCreds) {
    res.status(400).json({ error: 'لم يتم تفعيل حساب الإدارة بعد' });
    return;
  }

  if (
    safeEqualString(username, appState.adminCreds.username) &&
    verifyPassword(password, appState.adminCreds)
  ) {
    loginAttempts.delete(clientIp);
    res.json({ token: signAdminToken(username), username });
    return;
  }

  res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
});

// --- Protected Admin Endpoints ---
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const activeRooms = Array.from(rooms.values()).map((r) => ({
    code: r.code,
    game: r.game,
    playerCount: r.players.length,
    connectedCount: r.players.filter((p) => p.connected).length,
    roundIndex: r.roundIndex,
    phase: r.phase,
    players: r.players.map((p) => ({ name: p.name, score: p.score, isHost: p.isHost })),
  }));
  res.json({
    counts: {
      trivia: appState.trivia.length,
      family: appState.family.length,
      movies: appState.movies.length,
      rooms: activeRooms.length,
    },
    activeRooms,
    settings: appState.settings,
  });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const announcement =
    typeof req.body?.announcement === 'string' ? req.body.announcement.trim().slice(0, 200) : '';
  const enabledGames = req.body?.enabledGames as Partial<Record<PlayableGameId, boolean>> | undefined;
  const rawMusic = req.body?.backgroundMusic as Partial<AppSettings['backgroundMusic']> | undefined;
  const prevMusic = appState.settings.backgroundMusic || DEFAULT_SETTINGS.backgroundMusic!;

  const nextUrl =
    rawMusic && rawMusic.url !== undefined ? sanitizeAudioUrl(rawMusic.url) : prevMusic.url;
  const nextTitle =
    rawMusic && typeof rawMusic.title === 'string'
      ? rawMusic.title.trim().slice(0, 80)
      : prevMusic.title;
  const nextVolume =
    rawMusic && typeof rawMusic.volume === 'number'
      ? Math.min(1, Math.max(0.05, rawMusic.volume))
      : prevMusic.volume ?? 0.45;
  const nextEnabled =
    rawMusic && typeof rawMusic.enabled === 'boolean' ? rawMusic.enabled : prevMusic.enabled;

  appState.settings = {
    announcement,
    enabledGames: {
      trivia: typeof enabledGames?.trivia === 'boolean' ? enabledGames.trivia : appState.settings.enabledGames.trivia,
      family: typeof enabledGames?.family === 'boolean' ? enabledGames.family : appState.settings.enabledGames.family,
      bus: typeof enabledGames?.bus === 'boolean' ? enabledGames.bus : appState.settings.enabledGames.bus,
      movies: typeof enabledGames?.movies === 'boolean' ? enabledGames.movies : appState.settings.enabledGames.movies,
      ludo: typeof enabledGames?.ludo === 'boolean' ? enabledGames.ludo : appState.settings.enabledGames.ludo,
      domino: typeof enabledGames?.domino === 'boolean' ? enabledGames.domino : appState.settings.enabledGames.domino,
    },
    backgroundMusic: {
      enabled: Boolean(nextEnabled && nextUrl),
      title: nextTitle,
      url: nextUrl,
      isUploadedFile: nextUrl.startsWith('/api/music/file'),
      volume: nextVolume,
    },
  };
  savePersistedState(appState);
  res.json({ settings: appState.settings });
});

// Serve uploaded background music (supports HTTP Range for iOS/Android playback)
app.get('/api/music/file', (_req, res) => {
  const filename = appState.uploadedMusicFilename;
  if (!filename) {
    res.status(404).end();
    return;
  }
  const safePath = path.resolve(MUSIC_DIR, path.basename(filename));
  if (!safePath.startsWith(MUSIC_DIR + path.sep) || !fs.existsSync(safePath)) {
    res.status(404).end();
    return;
  }
  res.sendFile(safePath, {
    headers: {
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

// Upload background song (Admin only, max 15 MB)
const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/m4a': '.m4a',
  'audio/aac': '.m4a',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
};

app.post(
  '/api/admin/music/upload',
  requireAdmin,
  express.raw({ type: '*/*', limit: '15mb' }),
  (req, res) => {
    const rawMime = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const ext = ALLOWED_AUDIO_MIME_TO_EXT[rawMime];
    if (!ext) {
      res.status(400).json({ error: 'صيغة الملف غير مدعومة. ارفع ملف MP3 أو M4A أو WAV أو OGG.' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'لم يتم استلام ملف صوتي صالح' });
      return;
    }

    if (!fs.existsSync(MUSIC_DIR)) {
      fs.mkdirSync(MUSIC_DIR, { recursive: true });
    }

    // Delete previous uploaded file safely if it exists
    if (appState.uploadedMusicFilename) {
      const oldPath = path.resolve(MUSIC_DIR, path.basename(appState.uploadedMusicFilename));
      if (oldPath.startsWith(MUSIC_DIR + path.sep) && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    const newFilename = `bg-song-${Date.now()}${ext}`;
    const destPath = path.resolve(MUSIC_DIR, newFilename);
    if (!destPath.startsWith(MUSIC_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار الملف غير صالح' });
      return;
    }

    fs.writeFileSync(destPath, req.body);

    const rawTitleHeader = String(req.headers['x-music-title'] || '');
    let decodedTitle = 'أغنية التطبيق';
    try {
      const candidate = decodeURIComponent(rawTitleHeader).trim().slice(0, 80);
      if (candidate) decodedTitle = candidate;
    } catch {
      // keep default
    }

    const versionedUrl = `/api/music/file?v=${Date.now()}`;
    appState.uploadedMusicFilename = newFilename;
    appState.settings.backgroundMusic = {
      enabled: true,
      title: decodedTitle,
      url: versionedUrl,
      isUploadedFile: true,
      volume: appState.settings.backgroundMusic?.volume ?? 0.45,
    };
    savePersistedState(appState);
    res.json({ settings: appState.settings });
  }
);

app.delete('/api/admin/music', requireAdmin, (_req, res) => {
  if (appState.uploadedMusicFilename) {
    const oldPath = path.resolve(MUSIC_DIR, path.basename(appState.uploadedMusicFilename));
    if (oldPath.startsWith(MUSIC_DIR + path.sep) && fs.existsSync(oldPath)) {
      try {
        fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
    }
    appState.uploadedMusicFilename = undefined;
  }
  appState.settings.backgroundMusic = {
    enabled: false,
    title: '',
    url: '',
    isUploadedFile: false,
    volume: 0.45,
  };
  savePersistedState(appState);
  res.json({ settings: appState.settings });
});

app.delete('/api/admin/rooms/:code', requireAdmin, (req, res) => {
  const code = String(req.params.code || '').trim();
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'الغرفة غير موجودة' });
    return;
  }
  if (room.busTimer) clearTimeout(room.busTimer);
  const closeMsg = JSON.stringify({ type: 'room:closed', message: 'تم إغلاق الغرفة بواسطة الإدارة' });
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(closeMsg);
      ws.close();
    }
  }
  rooms.delete(code);
  res.json({ ok: true });
});

// Admin Trivia CRUD
app.post('/api/admin/content/trivia', requireAdmin, (req, res) => {
  const { question, options, correctIndex, explanation, difficulty } = req.body || {};
  if (
    typeof question !== 'string' ||
    !question.trim() ||
    !Array.isArray(options) ||
    options.length !== 4 ||
    options.some((o) => typeof o !== 'string' || !o.trim()) ||
    ![0, 1, 2, 3].includes(Number(correctIndex))
  ) {
    res.status(400).json({ error: 'يرجى إدخال السؤال و4 اختيارات وتحديد الإجابة الصحيحة' });
    return;
  }
  const item: TriviaQuestion = {
    id: `tr-adm-${Date.now()}`,
    difficulty: ['سهل', 'متوسط', 'صعب'].includes(difficulty) ? difficulty : 'متوسط',
    question: question.trim(),
    options: [options[0].trim(), options[1].trim(), options[2].trim(), options[3].trim()],
    correctIndex: Number(correctIndex) as 0 | 1 | 2 | 3,
    explanation: typeof explanation === 'string' && explanation.trim() ? explanation.trim() : 'سؤال مضاف من الإدارة.',
  };
  appState.trivia.unshift(item);
  savePersistedState(appState);
  res.json({ item });
});

app.delete('/api/admin/content/trivia/:id', requireAdmin, (req, res) => {
  if (appState.trivia.length <= 1) {
    res.status(400).json({ error: 'يجب الإبقاء على سؤال واحد على الأقل' });
    return;
  }
  const id = String(req.params.id);
  const before = appState.trivia.length;
  appState.trivia = appState.trivia.filter((q) => q.id !== id);
  if (appState.trivia.length === before) {
    res.status(404).json({ error: 'السؤال غير موجود' });
    return;
  }
  savePersistedState(appState);
  res.json({ ok: true });
});

// Admin Family CRUD
app.post('/api/admin/content/family', requireAdmin, (req, res) => {
  const { question, followUp } = req.body || {};
  if (typeof question !== 'string' || question.trim().length < 4) {
    res.status(400).json({ error: 'يرجى كتابة نص السؤال العائلي' });
    return;
  }
  const item: FamilyQuestion = {
    id: `fam-adm-${Date.now()}`,
    question: question.trim(),
    followUp: typeof followUp === 'string' && followUp.trim() ? followUp.trim() : 'ناقشوا الإجابة مع العيلة!',
  };
  appState.family.unshift(item);
  savePersistedState(appState);
  res.json({ item });
});

app.delete('/api/admin/content/family/:id', requireAdmin, (req, res) => {
  if (appState.family.length <= 1) {
    res.status(400).json({ error: 'يجب الإبقاء على سؤال واحد على الأقل' });
    return;
  }
  const id = String(req.params.id);
  const before = appState.family.length;
  appState.family = appState.family.filter((q) => q.id !== id);
  if (appState.family.length === before) {
    res.status(404).json({ error: 'السؤال غير موجود' });
    return;
  }
  savePersistedState(appState);
  res.json({ ok: true });
});

// Serve uploaded movie scene image
app.get('/api/movies/image/:filename', (req, res) => {
  const cleanName = path.basename(String(req.params.filename || ''));
  if (!/^mov-[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(cleanName)) {
    res.status(404).end();
    return;
  }
  const safePath = path.resolve(MOVIE_IMG_DIR, cleanName);
  if (!safePath.startsWith(MOVIE_IMG_DIR + path.sep) || !fs.existsSync(safePath)) {
    res.status(404).end();
    return;
  }
  res.sendFile(safePath, { headers: { 'Cache-Control': 'public, max-age=86400' } });
});

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// Admin upload movie scene image (max 5 MB)
app.post(
  '/api/admin/movies/image',
  requireAdmin,
  express.raw({ type: '*/*', limit: '5mb' }),
  (req, res) => {
    const rawMime = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const ext = ALLOWED_IMAGE_MIME_TO_EXT[rawMime];
    if (!ext) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة (JPG أو PNG أو WEBP فقط).' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'لم يتم استلام صورة صالحة' });
      return;
    }
    if (!fs.existsSync(MOVIE_IMG_DIR)) {
      fs.mkdirSync(MOVIE_IMG_DIR, { recursive: true });
    }
    const filename = `mov-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const destPath = path.resolve(MOVIE_IMG_DIR, filename);
    if (!destPath.startsWith(MOVIE_IMG_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار غير صالح' });
      return;
    }
    fs.writeFileSync(destPath, req.body);
    res.json({ imageUrl: `/api/movies/image/${filename}` });
  }
);

// Admin Movies CRUD
app.post('/api/admin/content/movies', requireAdmin, (req, res) => {
  const { title, emojis, imageUrl, year, actors, hint, distractors } = req.body || {};
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    (typeof emojis !== 'string' && typeof imageUrl !== 'string')
  ) {
    res.status(400).json({ error: 'يرجى كتابة اسم الفيلم وإضافة الإيموجي أو الصورة' });
    return;
  }
  const cleanEmojis = typeof emojis === 'string' && emojis.trim() ? emojis.trim() : '🎬🎞️⭐';
  const cleanImage = sanitizeImageUrl(imageUrl);
  const distList = Array.isArray(distractors) && distractors.length === 3
    ? distractors.map((d) => String(d).trim() || 'فيلم مصري')
    : ['اللمبي', 'عسل أسود', 'الجزيرة'];

  const item: EgyptianMovie = {
    id: `mov-adm-${Date.now()}`,
    title: title.trim(),
    emojis: cleanEmojis,
    ...(cleanImage ? { imageUrl: cleanImage } : {}),
    year: Number(year) || 2020,
    actors: typeof actors === 'string' && actors.trim() ? actors.trim() : 'نجوم السينما المصرية',
    hint: typeof hint === 'string' && hint.trim() ? hint.trim() : 'فيلم مصري شهير',
    distractors: [distList[0], distList[1], distList[2]],
  };
  appState.movies.unshift(item);
  savePersistedState(appState);
  res.json({ item });
});

app.patch('/api/admin/content/movies/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const movie = appState.movies.find((m) => m.id === id);
  if (!movie) {
    res.status(404).json({ error: 'الفيلم غير موجود' });
    return;
  }
  const cleanImage = sanitizeImageUrl(req.body?.imageUrl);
  movie.imageUrl = cleanImage || undefined;
  savePersistedState(appState);
  res.json({ item: movie });
});

app.delete('/api/admin/content/movies/:id', requireAdmin, (req, res) => {
  if (appState.movies.length <= 1) {
    res.status(400).json({ error: 'يجب الإبقاء على فيلم واحد على الأقل' });
    return;
  }
  const id = String(req.params.id);
  const before = appState.movies.length;
  appState.movies = appState.movies.filter((m) => m.id !== id);
  if (appState.movies.length === before) {
    res.status(404).json({ error: 'الفيلم غير موجود' });
    return;
  }
  savePersistedState(appState);
  res.json({ ok: true });
});

// --- HTTP & WebSocket Server ---
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    // Allow Vite HMR websocket or other paths to pass cleanly if needed; destroy unknown paths only in prod
    if (process.env.NODE_ENV === 'production') {
      socket.destroy();
    }
  }
});

wss.on('connection', (ws) => {
  let joinedRoomCode: string | null = null;
  let joinedPlayerId: string | null = null;

  ws.on('message', (rawData) => {
    let msg: { type?: string; [key: string]: unknown };
    try {
      msg = JSON.parse(String(rawData));
    } catch {
      return;
    }

    if (msg.type === 'room:join') {
      const code = String(msg.code || '').trim();
      const playerId = String(msg.playerId || '').trim();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'room:error', message: 'الغرفة غير موجودة أو انتهت' }));
        return;
      }
      const player = room.players.find((p) => p.id === playerId);
      if (!player) {
        ws.send(JSON.stringify({ type: 'room:error', message: 'اللاعب غير مسجل في الغرفة' }));
        return;
      }

      joinedRoomCode = code;
      joinedPlayerId = playerId;
      player.connected = true;
      room.sockets.set(playerId, ws);
      broadcastRoom(room);
      return;
    }

    if (!joinedRoomCode || !joinedPlayerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === joinedPlayerId);
    if (!player) return;

    const isHost = room.hostId === joinedPlayerId;

    if (msg.type === 'game:select' && isHost) {
      const nextGame = msg.game as PlayableGameId;
      if (['trivia', 'family', 'bus', 'movies', 'ludo', 'domino'].includes(nextGame)) {
        if (room.busTimer) {
          clearTimeout(room.busTimer);
          room.busTimer = undefined;
        }
        room.game = nextGame;
        room.phase = 'LOBBY';
        broadcastRoom(room);
      }
      return;
    }

    if (msg.type === 'round:start' && isHost) {
      startRoundForRoom(room);
      return;
    }

    if (msg.type === 'room:reset_scores' && isHost) {
      for (const p of room.players) p.score = 0;
      broadcastRoom(room);
      return;
    }

    // Trivia events
    if (msg.type === 'trivia:answer' && room.game === 'trivia' && room.phase === 'PLAYING' && room.triviaQuestion) {
      if (room.triviaRevealed) return;
      room.triviaAnswers = room.triviaAnswers || {};
      if (room.triviaAnswers[player.id]) return;

      const optIdx = Number(msg.optionIndex);
      if (![0, 1, 2, 3].includes(optIdx)) return;

      const isCorrect = optIdx === room.triviaQuestion.correctIndex;
      const alreadyCorrectCount = Object.values(room.triviaAnswers).filter((a) => a.correct).length;
      const pointsEarned = isCorrect ? (alreadyCorrectCount === 0 ? 15 : 10) : 0;

      room.triviaAnswers[player.id] = { optionIndex: optIdx, correct: isCorrect, pointsEarned };
      player.answeredCurrent = true;
      player.score += pointsEarned;

      const connectedPlayers = room.players.filter((p) => p.connected);
      if (connectedPlayers.length > 0 && connectedPlayers.every((p) => p.answeredCurrent)) {
        room.triviaRevealed = true;
        room.phase = 'REVEAL';
      }
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'trivia:reveal' && isHost && room.game === 'trivia') {
      room.triviaRevealed = true;
      room.phase = 'REVEAL';
      broadcastRoom(room);
      return;
    }

    // Family events
    if (msg.type === 'family:spin_turn' && isHost && room.game === 'family' && room.players.length > 0) {
      const rand = room.players[Math.floor(Math.random() * room.players.length)];
      room.familyTurnPlayerId = rand.id;
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'family:like' && room.game === 'family') {
      room.familyLikes = room.familyLikes || [];
      if (!room.familyLikes.includes(player.name)) {
        room.familyLikes.push(player.name);
        broadcastRoom(room);
      }
      return;
    }

    // Bus Complete events
    if (msg.type === 'bus:draft' && room.game === 'bus' && room.phase === 'PLAYING') {
      const answers = msg.answers as Record<string, unknown> | undefined;
      if (answers && typeof answers === 'object') {
        room.busSubmissions = room.busSubmissions || {};
        const clean: Record<string, string> = {};
        for (const cat of BUS_CATEGORIES) {
          const val = answers[cat.key];
          clean[cat.key] = typeof val === 'string' ? val.slice(0, 32) : '';
        }
        room.busSubmissions[player.id] = clean;
      }
      return;
    }

    if (msg.type === 'bus:stop' && room.game === 'bus' && room.phase === 'PLAYING') {
      const answers = msg.answers as Record<string, unknown> | undefined;
      if (answers && typeof answers === 'object') {
        room.busSubmissions = room.busSubmissions || {};
        const clean: Record<string, string> = {};
        for (const cat of BUS_CATEGORIES) {
          const val = answers[cat.key];
          clean[cat.key] = typeof val === 'string' ? val.slice(0, 32) : '';
        }
        room.busSubmissions[player.id] = clean;
      }
      stopAndScoreBusRound(room, player.name);
      return;
    }

    // Movies events
    if (msg.type === 'movie:guess' && room.game === 'movies' && room.phase === 'PLAYING' && room.movieItem) {
      if (room.movieRevealed) return;
      room.movieGuesses = room.movieGuesses || {};
      if (room.movieGuesses[player.id]?.correct) return;

      const guess = typeof msg.guess === 'string' ? msg.guess.trim() : '';
      if (!guess) return;

      const guessNorm = normalizeMovieTitle(guess);
      const targetNorm = normalizeMovieTitle(room.movieItem.title);
      const targetWithoutAl = targetNorm.startsWith('ال') ? targetNorm.slice(2) : targetNorm;
      const guessWithoutAl = guessNorm.startsWith('ال') ? guessNorm.slice(2) : guessNorm;

      const isCorrect =
        guessNorm === targetNorm ||
        guessWithoutAl === targetWithoutAl ||
        (guessNorm.length >= 4 && targetNorm.includes(guessNorm) && guessNorm.length >= targetNorm.length * 0.75);

      const alreadyCorrect = Object.values(room.movieGuesses).filter((g) => g.correct).length;
      const pts = isCorrect ? (alreadyCorrect === 0 ? 15 : 10) : 0;

      room.movieGuesses[player.id] = { correct: isCorrect, pointsEarned: pts };
      player.answeredCurrent = true;
      if (isCorrect) {
        player.score += pts;
      }

      const connectedPlayers = room.players.filter((p) => p.connected);
      if (connectedPlayers.length > 0 && connectedPlayers.every((p) => p.answeredCurrent)) {
        room.movieRevealed = true;
        room.phase = 'REVEAL';
      }
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'movie:reveal' && isHost && room.game === 'movies') {
      room.movieRevealed = true;
      room.phase = 'REVEAL';
      broadcastRoom(room);
      return;
    }

    // Ludo events
    if (msg.type === 'ludo:roll' && room.game === 'ludo' && room.phase === 'PLAYING' && room.ludoState) {
      const current = room.ludoState.participants[room.ludoState.turnIndex];
      if (!current || (current.id !== player.id && !(current.isBot && isHost))) return;
      room.ludoState = applyLudoRoll(room.ludoState);
      broadcastRoom(room);
      scheduleBotStepForRoom(room);
      return;
    }

    if (msg.type === 'ludo:move' && room.game === 'ludo' && room.phase === 'PLAYING' && room.ludoState) {
      const current = room.ludoState.participants[room.ludoState.turnIndex];
      if (!current || current.id !== player.id) return;
      const tokenId = typeof msg.tokenId === 'string' ? msg.tokenId : '';
      if (!tokenId) return;
      const nextState = applyLudoMove(room.ludoState, tokenId);
      room.ludoState = nextState;
      if (nextState.winnerHouse) {
        for (const p of room.players) {
          const part = nextState.participants.find((lp) => lp.id === p.id);
          if (part && part.color === nextState.winnerHouse) {
            p.score += 25;
          }
        }
      }
      broadcastRoom(room);
      scheduleBotStepForRoom(room);
      return;
    }

    // Domino events
    if (msg.type === 'domino:variant' && isHost && room.game === 'domino') {
      const v = msg.variant as DominoVariant;
      if (['draw', 'american', 'block', 'egyptian', 'threes'].includes(v)) {
        room.dominoVariant = v;
        if (room.phase !== 'LOBBY') {
          startRoundForRoom(room);
          return;
        }
        broadcastRoom(room);
      }
      return;
    }

    if (msg.type === 'domino:play' && room.game === 'domino' && room.phase === 'PLAYING' && room.dominoEngine) {
      const tileId = typeof msg.tileId === 'string' ? msg.tileId : '';
      const side = msg.side === 'left' ? 'left' : 'right';
      const nextEngine = playDominoTile(room.dominoEngine, player.id, tileId, side);
      if (nextEngine !== room.dominoEngine) {
        room.dominoEngine = nextEngine;
        room.dominoState = nextEngine.state;
        for (const p of room.players) {
          const dp = nextEngine.state.players.find((d) => d.id === p.id);
          if (dp) p.score = dp.score;
        }
        broadcastRoom(room);
        scheduleBotStepForRoom(room);
      }
      return;
    }

    if (msg.type === 'domino:draw' && room.game === 'domino' && room.phase === 'PLAYING' && room.dominoEngine) {
      const nextEngine = drawFromBoneyard(room.dominoEngine, player.id);
      if (nextEngine !== room.dominoEngine) {
        room.dominoEngine = nextEngine;
        room.dominoState = nextEngine.state;
        broadcastRoom(room);
        scheduleBotStepForRoom(room);
      }
      return;
    }

    if (msg.type === 'domino:pass' && room.game === 'domino' && room.phase === 'PLAYING' && room.dominoEngine) {
      const nextEngine = passDominoTurn(room.dominoEngine, player.id);
      if (nextEngine !== room.dominoEngine) {
        room.dominoEngine = nextEngine;
        room.dominoState = nextEngine.state;
        for (const p of room.players) {
          const dp = nextEngine.state.players.find((d) => d.id === p.id);
          if (dp) p.score = dp.score;
        }
        broadcastRoom(room);
        scheduleBotStepForRoom(room);
      }
      return;
    }
  });

  ws.on('close', () => {
    if (!joinedRoomCode || !joinedPlayerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    room.sockets.delete(joinedPlayerId);
    const player = room.players.find((p) => p.id === joinedPlayerId);
    if (player) {
      player.connected = false;
    }
    broadcastRoom(room);
  });
});

// Cleanup idle rooms older than 6 hours
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    const anyConnected = room.players.some((p) => p.connected);
    if (!anyConnected && room.createdAt < cutoff) {
      if (room.busTimer) clearTimeout(room.busTimer);
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

// Mount Vite dev middleware or production static assets
const distDir = path.resolve(process.cwd(), 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
