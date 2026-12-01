export type PlayableGameId = 'trivia' | 'family' | 'bus' | 'movies' | 'ludo' | 'domino';

export type GameId = 'home' | PlayableGameId | 'online' | 'admin';

export interface TriviaQuestion {
  id: string;
  difficulty: 'سهل' | 'متوسط' | 'صعب';
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface FamilyQuestion {
  id: string;
  question: string;
  followUp: string;
  isCustom?: boolean;
}

export interface FamilyPlayer {
  id: string;
  name: string;
  score: number;
}

export interface EgyptianMovie {
  id: string;
  title: string;
  emojis: string;
  imageUrl?: string;
  year: number;
  actors: string;
  hint: string;
  distractors: [string, string, string];
}

export interface BusCategory {
  key: 'boy' | 'girl' | 'animal' | 'plant' | 'object' | 'country' | 'food' | 'job';
  label: string;
  placeholder: string;
  defaultEnabled: boolean;
}

export interface AppStats {
  triviaBestScore: number;
  triviaTotalAnswered: number;
  triviaTotalCorrect: number;
  familyCardsDrawn: number;
  busRoundsPlayed: number;
  moviesSolvedIds: string[];
  ludoWins: number;
  dominoWins: number;
}

export interface BackgroundMusicConfig {
  enabled: boolean;
  title: string;
  url: string;
  isUploadedFile?: boolean;
  volume?: number;
}

export interface AppSettings {
  announcement: string;
  enabledGames: Record<PlayableGameId, boolean>;
  backgroundMusic?: BackgroundMusicConfig;
}

export interface AppContentPayload {
  trivia: TriviaQuestion[];
  family: FamilyQuestion[];
  movies: EgyptianMovie[];
  settings: AppSettings;
}

// Ludo Types
export type LudoHouseColor = 'red' | 'green' | 'yellow' | 'blue';

export interface LudoToken {
  id: string;
  color: LudoHouseColor;
  /** -1 = Home Yard, 0..50 = Outer Track steps from house start, 51..55 = Home Stretch, 56 = Finished */
  progress: number;
}

export interface LudoParticipant {
  id: string;
  name: string;
  color: LudoHouseColor;
  isBot?: boolean;
  captures: number;
  finishedCount: number;
}

export interface LudoBoardState {
  participants: LudoParticipant[];
  activeHouses: LudoHouseColor[];
  tokens: LudoToken[];
  turnIndex: number;
  diceValue: number | null;
  hasRolled: boolean;
  consecutiveSixes: number;
  winnerHouse: LudoHouseColor | null;
  statusMessage: string;
  lastCaptureInfo?: string;
}

// Domino Types
export type DominoVariant = 'draw' | 'american' | 'block' | 'egyptian' | 'threes';
export type DominoDeckType = 'd6' | 'd9' | 'd12';

export interface DominoTile {
  id: string;
  a: number;
  b: number;
}

export interface DominoChainItem {
  id: string;
  left: number;
  right: number;
  isDouble: boolean;
}

export interface DominoPlayerState {
  id: string;
  name: string;
  isBot?: boolean;
  score: number;
}

export interface DominoBoardState {
  variant: DominoVariant;
  deckType: DominoDeckType;
  targetScore: number;
  players: DominoPlayerState[];
  chain: DominoChainItem[];
  boneyardCount: number;
  handCounts: Record<string, number>;
  myHand?: DominoTile[];
  turnIndex: number;
  consecutivePasses: number;
  roundNumber: number;
  roundWinnerId: string | null;
  roundEndReason: string;
  matchWinnerId: string | null;
  statusMessage: string;
  lastPointsScored: number;
}

// Online Multiplayer Room Types
export interface OnlinePlayer {
  id: string;
  name: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  answeredCurrent?: boolean;
}

export interface BusSubmissionResult {
  word: string;
  points: number;
  valid: boolean;
  note: string;
}

export interface OnlineRoomState {
  code: string;
  game: PlayableGameId;
  hostId: string;
  maxPlayers: number;
  players: OnlinePlayer[];
  roundIndex: number;
  phase: 'LOBBY' | 'PLAYING' | 'REVEAL';
  // Trivia online state
  triviaQuestion?: TriviaQuestion;
  triviaRevealed?: boolean;
  triviaAnswers?: Record<string, { optionIndex: number; correct: boolean; pointsEarned: number }>;
  // Family online state
  familyCard?: FamilyQuestion;
  familyTurnPlayerId?: string;
  familyLikes?: string[];
  // Bus online state
  busLetter?: string;
  busCategories?: BusCategory[];
  busEndTime?: number;
  busStoppedBy?: string;
  busSubmissions?: Record<string, Record<string, string>>;
  busEvaluated?: Record<string, Record<string, BusSubmissionResult>>;
  // Movies online state
  movieItem?: EgyptianMovie;
  movieChoices?: string[];
  movieRevealed?: boolean;
  movieGuesses?: Record<string, { correct: boolean; pointsEarned: number }>;
  // Ludo online state
  ludoState?: LudoBoardState;
  // Domino online state
  dominoVariant?: DominoVariant;
  dominoState?: DominoBoardState;
}
