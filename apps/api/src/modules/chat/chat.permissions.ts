// Who may do what in meeting chat (F03 design.md 3.1). The one place chat rights live: every chat
// service asks here. Roles come from the F02 role table (calls.permissions.ts), read fresh each time.
import type { ChatMode } from "@meetapp/contracts";
import type { Group, MeetingRole } from "../calls/calls.permissions.ts";

export type ChatAction =
  | "read"
  | "download"
  | "send"
  | "react"
  | "vote"
  | "attach"
  | "editOwn"
  | "deleteOwn"
  | "deleteAny"
  | "pin"
  | "createPoll"
  | "closeAnyPoll"
  | "setMode";

/** Where the person stands in this meeting. Lobby, left and removed people get nothing during the call. */
export type ChatPresence = "lobby" | "in_call" | "left" | "removed";

export interface ChatFacts {
  role: MeetingRole;
  group: Group;
  presence: ChatPresence;
  /** The meeting's chat setting now (during a call) or at the end of the latest call (afterwards). */
  mode: ChatMode;
  /** Whether a call of this meeting is running. */
  callRunning: boolean;
}

const ORGANIZERS: readonly MeetingRole[] = ["organizer", "co_organizer"];
const POLL_MAKERS: readonly MeetingRole[] = ["organizer", "co_organizer", "presenter"];
const WRITING: ReadonlySet<ChatAction> = new Set(["send", "react", "vote", "attach", "createPoll"]);

const isOrganizer = (role: MeetingRole) => ORGANIZERS.includes(role);

/** During a running call, for someone admitted or in it (design 3.1, first rows). */
function canDuringCall(action: ChatAction, facts: ChatFacts): boolean {
  if (WRITING.has(action) && facts.mode === "off") return false;
  switch (action) {
    case "read":
    case "send":
    case "react":
    case "vote":
    case "editOwn":
    case "deleteOwn":
      return true;
    case "attach":
    case "download":
      return facts.group !== "guest";
    case "createPoll":
      return POLL_MAKERS.includes(facts.role);
    case "deleteAny":
    case "pin":
    case "closeAnyPoll":
    case "setMode":
      return isOrganizer(facts.role);
  }
}

/**
 * After the meeting (no call running), for signed-in people who took part and weren't removed:
 * read-only, except organizer and co-organizer clean-up (AC-F03-11, 36, 42).
 */
function canAfterMeeting(action: ChatAction, facts: ChatFacts): boolean {
  if (facts.group === "guest") return false;
  const reads = facts.mode === "in_meeting" ? isOrganizer(facts.role) : true;
  if (action === "read" || action === "download") return reads;
  if (action === "deleteAny" || action === "pin") return reads && isOrganizer(facts.role);
  // The setting can be changed between calls; it applies to the next call (design 3.8).
  return action === "setMode" && isOrganizer(facts.role);
}

/** What chat people may ask for in a meeting chat outside a call (F18 design.md 3). */
export const OUTSIDE_CALL_ACTIONS = [
  "read",
  "download",
  "send",
  "react",
  "attach",
  "editOwn",
  "deleteOwn",
  "typing",
  "deleteAny",
  "pin",
  "setMode",
  "markRead",
  "mute",
  "pinChat",
  "hide",
  // Group-chat and call tools meeting chats never have (D099).
  "chatCall",
  "createPoll",
  "vote",
  "closeAnyPoll",
  "members",
  "addPeople",
  "removePeople",
  "rename",
  "leave",
  "requests",
] as const;
export type OutsideCallAction = (typeof OUTSIDE_CALL_ACTIONS)[number];

/** Where a person stands in a meeting chat, read fresh for each request (F18 design.md 3). */
export interface OutsideCallFacts {
  /** Has an accepted chat-people row. */
  chatPerson: boolean;
  /** The organizer, or a co-organizer who is still a workspace member. */
  organizer: boolean;
  /** The meeting's chat setting now (one for the whole series). */
  mode: ChatMode;
  /** The meeting or series is cancelled, or its organizer left the workspace (AC-F18-13). */
  stopped: boolean;
  /** Not a member of the meeting's workspace. */
  external: boolean;
  /** The workspace turned off chat with people outside it (AC-F14-27). */
  outsideOff: boolean;
  callRunning: boolean;
  /** This person is in the running call. */
  inCall: boolean;
}

/** Why an action is refused, which the routes turn into 404 or a 403 with a reason. */
export type OutsideCallRefusal = "not_found" | "chat_off" | "in_meeting_only" | "cancelled" | "outside_off";

const OUTSIDE_WRITES: ReadonlySet<OutsideCallAction> = new Set([
  "send",
  "react",
  "attach",
  "editOwn",
  "deleteOwn",
  "typing",
]);
const OWN_CHAT: ReadonlySet<OutsideCallAction> = new Set(["read", "download", "markRead", "mute", "pinChat", "hide"]);

/** Reading: chat people, except that In-meeting only keeps the chat inside the call (AC-F18-03). */
function readsOutsideCall(facts: OutsideCallFacts): boolean {
  if (!facts.chatPerson) return false;
  return facts.mode !== "in_meeting" || facts.inCall || (!facts.callRunning && facts.organizer);
}

/** The reason a write is refused to someone who may read, or null when it is allowed. */
function writeRefusal(facts: OutsideCallFacts): OutsideCallRefusal | null {
  if (facts.mode === "off") return "chat_off";
  if (facts.mode === "in_meeting") return "in_meeting_only";
  if (facts.stopped) return "cancelled";
  if (facts.external && facts.outsideOff) return "outside_off";
  return null;
}

/** The organizer tools: remove (also with Off, D099), pin (On only) and the setting. */
function organizerRefusal(action: OutsideCallAction, facts: OutsideCallFacts): OutsideCallRefusal | null {
  if (!facts.organizer) return "not_found";
  if (facts.stopped) return "cancelled";
  if (action === "pin" && facts.mode !== "on") return facts.mode === "off" ? "chat_off" : "in_meeting_only";
  return null;
}

/**
 * Why a chat person may not do `action` in a meeting chat outside a call (or someone outside the call
 * while one runs), or null when they may (F18 design.md 3; AC-F18-01–05, 08, 13). People in the call
 * use `canChat` with their ticket.
 */
export function outsideCallRefusal(action: OutsideCallAction, facts: OutsideCallFacts): OutsideCallRefusal | null {
  if (action === "setMode") return facts.chatPerson ? organizerRefusal(action, facts) : "not_found";
  if (!readsOutsideCall(facts)) return "not_found";
  if (OWN_CHAT.has(action)) return null;
  if (OUTSIDE_WRITES.has(action)) return writeRefusal(facts);
  if (action === "deleteAny" || action === "pin") return organizerRefusal(action, facts);
  return "not_found";
}

export const canOutsideCall = (action: OutsideCallAction, facts: OutsideCallFacts): boolean =>
  outsideCallRefusal(action, facts) === null;

/**
 * Whether a person may do `action` in this meeting's chat. Own-message edits are further limited to
 * the call the message was sent in, which the service checks with the message's `call_id`.
 */
export function canChat(action: ChatAction, facts: ChatFacts): boolean {
  if (facts.presence === "removed" || facts.presence === "lobby") return false;
  if (facts.callRunning) return facts.presence === "in_call" && canDuringCall(action, facts);
  return facts.presence === "left" && canAfterMeeting(action, facts);
}
