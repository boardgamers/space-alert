export type Zone = "red" | "white" | "blue";
export type Deck = "upper" | "lower";
export type Station = `${Zone}-${Deck}`;
export type Stage = "presence" | "countdown" | "programming" | "resolution" | "cancelled";

export interface TrackView {
  id: number;
  length: number;
  marks: [number, string][];
}

export interface ZoneState {
  shield: number;
  reactor: number;
  damage: string[];
}

export interface BotState {
  station: Station;
  owner: number | null;
  disabled: boolean;
}

export interface CrewState {
  id: number;
  station: Station;
  knockedOut: boolean;
  bots: number | null;
  space: number;
  prepared?: boolean;
}

export interface ShipState {
  zones: Record<Zone, ZoneState>;
  fuel: number;
  rockets: number;
  rocketFlight?: { launched: number; strength: number; crew: number }[];
  bots: BotState[];
  crew: CrewState[];
  computer: boolean[];
  visual: number[];
  preparedWeapons?: Station[];
  bonus?: number;
  destroyed?: boolean;
}

export interface ThreatEffect {
  type: string;
  amount?: number | string;
  zones?: string;
  mode?: string;
  stat?: string;
  name?: string;
  direction?: string;
  system?: string;
  scope?: string;
  phasedAmount?: number;
  phasedDirection?: string;
  onlyPhasedIn?: boolean;
  ifCrew?: boolean;
  ifDamaged?: boolean;
  ifUndamaged?: boolean;
  belowDamage?: number;
  unlessFlag?: boolean;
}

export interface ThreatView {
  instance: number;
  id?: string;
  cardId?: string;
  name: string;
  position: "external" | "internal";
  severity?: "normal" | "serious";
  zone?: Zone;
  stations?: Station[];
  repair?: string;
  hp: number;
  damage?: number;
  shield: number;
  speed: number;
  turn: number;
  status: string;
  positionOnTrack?: number;
  track?: TrackView;
  effects?: Record<string, ThreatEffect[]>;
  flags?: string[];
  phasing?: boolean;
  phasedOut?: boolean;
  stealth?: boolean;
  cryo?: boolean;
  pulseBreaksShield?: boolean;
  noRockets?: boolean;
  rocketImmune?: boolean;
  noHeavy?: boolean;
  rocketMagnet?: boolean;
  behemoth?: boolean;
  retaliates?: boolean;
  deathSplash?: number;
  returnsFire?: boolean;
  grows?: boolean;
  rocketDeflects?: boolean;
  megashield?: boolean;
  polarized?: boolean;
  spans?: boolean;
  accelerates?: number;
  slowsWhenHit?: number;
  maxTargetRange?: number;
  card?: ThreatView;
  calledCard?: { card: ThreatView; calledCard?: unknown } | null;
}

export interface CardView {
  id: string;
  kind: "normal" | "heroic" | "special";
  owner?: number;
  sides?: string[][];
  side?: number;
  category?: "movement" | "action";
  double?: boolean;
  count?: number;
}

export interface ProgramSlot {
  turn: number;
  revision: number;
  cards: CardView[];
}

export interface ResolutionOutcome {
  survived: boolean;
  score: number;
  threatPoints: number;
  visual: number;
  penalties: number;
}

export interface ResolutionFrame {
  turn: number;
  step: "appear" | "crew" | "damage" | "threats" | "computer";
  logEnd: number;
  ship: ShipState;
  threats: ThreatView[];
}

export interface ResolutionEvent {
  id?: number;
  turn: number;
  step?: string;
  type: string;
  crew?: number;
  threat?: number;
  station?: Station;
  zone?: Zone;
  from?: Station;
  to?: Station;
  amount?: number;
  damage?: number;
  shield?: number;
  absorbed?: number;
  weapons?: string[];
  hits?: { kind: string; strength: number }[];
  rawDamage?: number;
  polarized?: boolean;
  capped?: boolean;
  phase?: number;
  count?: number;
  name?: string;
  tier?: string;
  reason?: string;
  action?: string;
  mark?: string;
  tile?: string;
  source?: number;
  strength?: number;
  range?: number;
  system?: string;
  prevented?: boolean;
}

export interface ResolutionView {
  turn: number;
  step: "appear" | "crew" | "damage" | "threats" | "computer";
  lastTurn: number;
  finalTurn: number;
  outcome: ResolutionOutcome | null;
  log: ResolutionEvent[];
  frames: ResolutionFrame[];
}

export interface PlayerView {
  seat: number;
  name?: string;
  ready: boolean;
  readyUntil?: number;
  present?: boolean;
  planningPhase: number;
  finishedPlanning: boolean;
}

export interface AnnouncementLogEntry {
  at: number;
  type: string;
  event?: {
    type: string;
    phase?: number;
    turn?: number;
    position?: "external" | "internal";
    severity?: "normal" | "serious";
    zone?: Zone;
    confirmed?: boolean;
    seconds?: number;
    cards?: number;
  };
}

export interface TutorialView {
  id: string;
  title?: string;
  instructions?: string[];
  basics?: boolean;
  phaseLesson?: boolean;
  targetStation?: Station;
  clockRunning?: boolean;
  timing?: boolean;
  scenario?: string;
  clockStarted?: boolean;
  nativeStep?: number;
  nativeCheckpoint?: number;
  canReturnToPlanning?: boolean;
}

export interface CampaignView {
  id: string;
  limit: number;
  missions: { title?: string; outcome?: ResolutionOutcome; metadata?: unknown }[];
  outcome?: ResolutionOutcome | null;
}

export interface ExplorerView {
  id: string;
  name: string;
  level: number;
  xp: number;
  clones?: number;
  cloning?: boolean;
  deceased?: boolean;
  activeRun?: boolean;
  specializations: Record<string, number>;
  equipped?: string;
  achievements?: string[];
  eligible?: string[];
  editable?: boolean;
  runs?: { id: string; survived: boolean; score: number }[];
}

export interface GameView {
  solo: boolean;
  crewSize: number;
  seed?: string;
  catalogue?: string;
  difficulty?: number[] | number;
  seriousDifficulty?: number[] | number;
  specializations: ({ name: string; level: number } | null)[];
  tracks: Record<Zone | "internal", TrackView>;
  ship: ShipState;
  hand: CardView[];
  androidCards: CardView[];
  dataCredits: number;
  androidDataCredits: number;
  canDrawAndroid: boolean;
  transferUsed: boolean;
  programs: ProgramSlot[][];
  threats: ThreatView[];
  teleportTokens: [number, number][];
  resolution: ResolutionView | null;
  campaign?: CampaignView | null;
}

export interface MissionSummary {
  id: string;
  title: string;
  doubleActions?: boolean;
  phaseEndsMs?: number[];
}

export interface ViewSnapshot {
  game: GameView | null;
  version?: number;
  revision: number;
  stage: Stage;
  serverNow: number;
  missionStartAt: number;
  mission: {
    id: string;
    title: string;
    doubleActions?: boolean;
    phaseEndsMs: number[];
  };
  crewSize: number;
  players: PlayerView[];
  nextSequence: number | null;
  phase: number;
  communicationsAvailable: boolean;
  transferClosesAt: number | null;
  log: AnnouncementLogEntry[];
  cancellation?: unknown;
  untimed?: boolean;
  clockRunning?: boolean;
  tutorial?: TutorialView;
  bgs?: {
    missionNumber?: number;
    settings?: Record<string, string>;
  };
  explorers?: ExplorerView[];
  careerIds?: string[];
}

export interface BgsAppearance {
  playerColors?: string[];
  playerSymbols?: string[];
  players?: ({ pro?: boolean } | undefined)[];
  supporterBadge?: { url: string; label: string };
}

export interface Preferences {
  locale?: string;
  sound?: boolean;
  analysis?: boolean;
  platformChat?: boolean;
  bgs?: BgsAppearance;
}

export interface ToastState {
  iconName: string;
  tone: string;
  zone: string | null;
  text: string;
  sticky: boolean;
  seq: number;
}

export interface CardSelection {
  id: string;
  side: number;
}

export interface ConsoleHost {
  tutorial?: boolean;
  locale?: string;
  missions?: MissionSummary[];
  command: (cmd: Record<string, unknown>) => Promise<unknown>;
  tutorialPost?: (path: string, body: Record<string, unknown>) => Promise<unknown>;
  openLesson?: (id: string) => void;
  openChat?: () => boolean;
  updatePreference?: (name: string, value: string | number | boolean) => boolean;
  cue?: (kind: string, pan?: number) => void;
  onDisplayedResolutionFrames?: (frames: ResolutionFrame[]) => void;
}
