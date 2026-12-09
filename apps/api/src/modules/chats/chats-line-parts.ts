// The live line's shapes (D064; F14 design.md 3.4): what a server's hub needs, and one open line.
import type { LineServerMessage } from "@meetapp/contracts";
import type { WebSocket } from "@fastify/websocket";
import type { Redis } from "ioredis";
import type { LineControl, LivePublisher } from "./chats-live.ts";
import type { PresenceStore } from "./chats-presence.ts";

export interface LineDeps {
  redis: Redis;
  live: LivePublisher;
  /** The chats the person is in now (accepted members). */
  conversationsOf: (userId: string) => Promise<string[]>;
  /** F18: may this person type in this chat now (meeting chats follow the right to write). */
  mayType?: (userId: string, conversationId: string) => Promise<boolean>;
  person: (userId: string) => Promise<{ name: string; readReceipts: boolean } | undefined>;
  /** Status (AC-F14-26): where lines report activity, and the status service. */
  presence: PresenceStore;
  status: { announce: (userId: string) => Promise<void>; audience: (viewer: string) => Promise<Set<string>> };
  now?: () => number;
  /** F15: rings still sounding for the person, sent when a line opens (TC-F15-44). */
  ringsFor?: (userId: string) => Promise<LineServerMessage[]>;
}

export interface Line {
  id: string;
  userId: string;
  socket: WebSocket;
  stillSignedIn: () => Promise<boolean>;
  conversations: Set<string>;
  name: string;
  readReceipts: boolean;
  lastPing: number;
  typing: number[];
  /** This line's presence writes, one after another, so the "closed" clean-up always comes last. */
  writes: Promise<unknown>;
  /** People whose status this person may see; their status channels are followed. */
  audience: Set<string>;
  activeAt: number;
  locked: boolean;
}

/** The app's message as JSON; not JSON gives undefined, which the schema then refuses (closing the line). */
export function parseJson(data: Buffer): unknown {
  try {
    return JSON.parse(data.toString("utf8"));
  } catch {
    return undefined;
  }
}

/** A message heard on Redis, or undefined when it isn't an object of JSON. */
export function parseRedis(raw: string): LineServerMessage | LineControl | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null ? (value as LineServerMessage | LineControl) : undefined;
  } catch {
    return undefined;
  }
}

export const IDLE_MS = 2 * 60 * 1000;
export const CHECK_MS = 1000;
/** F18 safety net: every line re-reads what it follows this often (S1). */
export const REFRESH_MS = 60_000;
const TYPING = { max: 10, windowMs: 10_000 };
/** Status is worked out again this often for the people with lines here (Away after 5 minutes idle). */
export const STATUS_SWEEP_MS = 30 * 1000;
export const linesKey = (userId: string) => `meetapp:chats:lines:${userId}`;

/** At most 10 typing signals in 10 seconds per line; extra ones are dropped (AC-F14-23). */
export function takeTypingTurn(line: Line, at: number): boolean {
  line.typing = line.typing.filter((time) => at - time < TYPING.windowMs);
  if (line.typing.length >= TYPING.max) return false;
  line.typing.push(at);
  return true;
}

/** A check that fails (the database dropped a connection) keeps the line: the next second asks again. */
export async function signedIn(line: Line): Promise<boolean> {
  try {
    return await line.stillSignedIn();
  } catch {
    return true;
  }
}
