import { z } from "zod";

// Условные параметры игровой метки, а не медицинские критерии.
export const childfreeRules = {
  chancePercent: 15,
  automaticAge: { female: 55, default: 75 },
} as const;

export const cardLabels = {
  profession: "Профессия",
  bio: "Пол и возраст",
  health: "Здоровье",
  hobby: "Хобби",
  phobia: "Фобия",
  inventory: "Инвентарь",
  largeInventory: "Крупный инвентарь",
  humanTrait: "Человеческая черта",
  fact: "Дополнительный факт",
} as const;

export const cardKinds = [
  "profession", "bio", "humanTrait", "health", "hobby", "phobia", "inventory", "largeInventory", "fact",
] as const;
export type CardKind = (typeof cardKinds)[number];
export const maxRevealedPerPlayer = cardKinds.length - 1;
export type Card = { kind: CardKind; value: string; revealed: boolean };

// Минимальный стаж в месяцах, название уровня и диапазон для правил.
export const experienceLevels = {
  profession: [
    [0, "Новичок", "До 3 месяцев"],
    [3, "Стажёр", "От 3 месяцев до 1 года"],
    [12, "Любитель", "От 1 года до 2 лет"],
    [24, "Опытный", "От 2 до 5 лет"],
    [60, "Профессионал", "От 5 до 10 лет"],
    [120, "Эксперт", "От 10 лет"],
  ],
  hobby: [
    [0, "Новичок", "До 3 месяцев"],
    [3, "Любитель", "От 3 месяцев до 1 года"],
    [12, "Опытный", "От 1 года до 2 лет"],
    [24, "Продвинутый", "От 2 до 5 лет"],
    [60, "Мастер", "От 5 лет"],
  ],
} as const;

export const actionIds = [
  "exchange", "immunity", "cancel-vote", "double-vote", "force-reveal", "peek",
  "cure", "redraw", "copy", "shuffle", "disarm", "protect",
] as const;
export const actionCardSchema = z.strictObject({
  id: z.enum(actionIds),
  title: z.string().min(1),
  description: z.string().min(1),
});
export type ActionCard = z.infer<typeof actionCardSchema>;
export type ActionId = ActionCard["id"];

export const bunkerSchema = z.strictObject({
  title: z.string().min(1),
  area: z.number().positive(),
  duration: z.string().trim().min(1).max(80),
  supplies: z.string().min(1),
  feature: z.string().min(1),
});
export type Bunker = z.infer<typeof bunkerSchema>;
export type CustomBunker = Partial<Bunker>;

const optionalBunkerText = (max: number, multiline = false) => z.string()
  .transform((value) => value.replace(/\r\n?/g, "\n"))
  .pipe(z.string().trim().max(max).regex(multiline ? /^(?:[^\p{Cc}]|\n)*$/u : /^[^\p{C}]*$/u))
  .transform((value) => value || undefined)
  .optional();

export const customBunkerSchema = z.strictObject({
  title: optionalBunkerText(120),
  area: z.number().positive().optional(),
  duration: optionalBunkerText(80),
  supplies: optionalBunkerText(400, true),
  feature: optionalBunkerText(400, true),
}).transform((value): CustomBunker => Object.fromEntries(
  Object.entries(value).filter((entry): entry is [string, string | number] => entry[1] !== undefined),
));

export const minPlayers = 4;
export const maxPlayersLimit = 64;
export const maxCustomScenarioLength = 400;

export const customScenarioSchema = z.string()
  .transform((value) => value.replace(/\r\n?/g, "\n"))
  .pipe(z.string().trim().max(maxCustomScenarioLength).regex(/^(?:[^\p{Cc}]|\n)*$/u));

export function minimumPlayers(debugMode: boolean): number {
  return debugMode ? 1 : minPlayers;
}

export const roomCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z2-9]{5}$/);
const nickname = z.string().trim().min(1).max(24).regex(/^[^\p{C}]+$/u);
const playerId = z.uuid();
export const createRoomSchema = z.strictObject({
  nickname,
  hostPlays: z.boolean().default(true),
  debugMode: z.boolean().default(false),
  maxPlayers: z.number().int().min(minPlayers).max(maxPlayersLimit).default(16),
  bunkerSeats: z.number().int().min(1).max(maxPlayersLimit - 1).optional(),
  revealsPerRound: z.number().int().min(1).max(cardKinds.length).optional(),
  customScenario: customScenarioSchema.optional(),
  customBunker: customBunkerSchema.optional(),
}).refine((value) => value.bunkerSeats === undefined || value.bunkerSeats < value.maxPlayers);
export type CreateRoomInput = z.input<typeof createRoomSchema>;
export type RoomSettings = Omit<z.output<typeof createRoomSchema>, "nickname" | "customScenario" | "customBunker">;

export type Phase = "lobby" | "reveal-round" | "voting" | "revote" | "elimination" | "finished";
export type Peek = { playerId: string; card: Card };
export type ActionLog = { playerId: string; actionId: ActionId; title: string; targetId?: string };

export type Player = {
  id: string;
  nickname: string;
  isBot?: true;
  token: string;
  socketId?: string;
  disconnectedAt?: number;
  participates: boolean;
  age?: number;
  cards: Card[];
  action?: ActionCard;
  peeked?: Peek;
  alive: boolean;
};

export type GameState = {
  phase: Exclude<Phase, "lobby">;
  round: number;
  solo: boolean;
  seats: number;
  catastrophe: string;
  bunker: Bunker;
  revealedThisRound: Record<string, number>;
  revealTarget: number;
  revealLimits: Record<string, number>;
  ballotId: number;
  isRunoff: boolean;
  candidates: string[];
  votes: Record<string, string>;
  immunity: string[];
  doubleVotes: string[];
  eliminated: string[];
  actions: ActionLog[];
  timerEndsAt?: number;
  timerRemainingMs?: number;
};

export type RoomEvent = {
  id: number;
  round?: number;
  category: string;
  message: string;
};

export type Room = {
  events: RoomEvent[];
  code: string;
  settings: RoomSettings;
  hostId: string;
  players: Map<string, Player>;
  customScenario?: string;
  customBunker?: CustomBunker;
  game?: GameState;
  lastActivity: number;
  hostAbsentSince?: number;
};

export type PublicPlayer = {
  id: string;
  nickname: string;
  isBot?: true;
  connected: boolean;
  participates: boolean;
  alive: boolean;
  cards: Array<{ kind: CardKind; value?: string; revealed: boolean }>;
  progress?: { revealed: number; required: number };
};

export type PlayerView = {
  events: RoomEvent[];
  code: string;
  preview?: "self" | "bot";
  hostId: string;
  hostTransferAt?: number;
  settings: RoomSettings;
  customScenario?: string;
  customBunker?: CustomBunker;
  phase: Phase;
  players: PublicPlayer[];
  self: { id: string; cards: Card[]; action?: ActionCard; peeked?: Peek; vote?: string };
  game?: {
    round: number;
    solo: boolean;
    seats: number;
    catastrophe: string;
    bunker: Bunker;
    ballotId: number;
    candidates: string[];
    voted: number;
    eligibleVoters: number;
    eliminated: string[];
    actions: ActionLog[];
    revealProgress: { revealed: number; required: number };
    timer?: { endsAt: number; serverNow: number } | { paused: true; remainingMs: number };
  };
};

export type Session = { code: string; token: string };
export const sessionSchema = z.strictObject({ code: roomCodeSchema, token: z.string().regex(/^[\da-f]{64}$/) });
export const joinSchema = z.strictObject({ code: roomCodeSchema, nickname });
export const previewSchema = z.strictObject({ playerId: playerId.nullable() });

export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("start") }),
  z.strictObject({ type: z.literal("add-bot") }),
  z.strictObject({ type: z.literal("remove-bot"), targetId: playerId }),
  z.strictObject({ type: z.literal("set-custom-scenario"), customScenario: customScenarioSchema }),
  z.strictObject({ type: z.literal("set-custom-bunker"), customBunker: customBunkerSchema }),
  z.strictObject({ type: z.literal("claim-host") }),
  z.strictObject({ type: z.literal("reveal"), kind: z.enum(cardKinds), round: z.number().int().positive() }),
  z.strictObject({ type: z.literal("finish-solo"), ballotId: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal("open-voting"), round: z.number().int().positive(), ballotId: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal("vote"), targetId: playerId, ballotId: z.number().int().positive() }),
  z.strictObject({ type: z.literal("close-voting"), ballotId: z.number().int().positive() }),
  z.strictObject({ type: z.literal("next-round"), round: z.number().int().positive() }),
  z.strictObject({
    type: z.literal("start-timer"),
    seconds: z.number().int().min(1).max(3600),
    round: z.number().int().positive(),
  }),
  z.strictObject({ type: z.literal("stop-timer"), round: z.number().int().positive() }),
  z.strictObject({
    type: z.literal("add-timer"),
    seconds: z.number().int().min(1).max(3600),
    round: z.number().int().positive(),
  }),
  z.strictObject({ type: z.literal("pause-timer"), round: z.number().int().positive() }),
  z.strictObject({
    type: z.literal("action"),
    actionId: z.enum(actionIds),
    targetId: playerId.optional(),
    kind: z.enum(cardKinds).optional(),
    round: z.number().int().positive(),
    ballotId: z.number().int().nonnegative(),
  }),
]);
export type Command = z.infer<typeof commandSchema>;

export type Reply<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: "session-expired" | "room-not-found" };

export interface ClientToServerEvents {
  join: (input: z.input<typeof joinSchema>, ack: (reply: Reply<Session>) => void) => void;
  resume: (input: Session, ack: (reply: Reply<Session>) => void) => void;
  preview: (input: z.input<typeof previewSchema>, ack: (reply: Reply) => void) => void;
  command: (input: Command, ack: (reply: Reply) => void) => void;
}

export interface ServerToClientEvents {
  view: (view: PlayerView) => void;
  "session-replaced": () => void;
  "room-closed": () => void;
}
