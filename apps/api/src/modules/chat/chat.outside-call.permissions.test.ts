// Unit tests for the meeting chat rights outside a call (F18 design.md 3): every combination of chat
// person, organizer, chat setting, call state, stopped meeting, external person and outside chat.
import { CHAT_MODES } from "@meetapp/contracts";
import { describe, expect, it } from "vitest";
import {
  canOutsideCall,
  outsideCallRefusal,
  OUTSIDE_CALL_ACTIONS,
  type OutsideCallAction,
  type OutsideCallFacts,
} from "./chat.permissions.ts";

const WRITES: OutsideCallAction[] = ["send", "react", "attach", "editOwn", "deleteOwn", "typing"];
const OWN_CHAT: OutsideCallAction[] = ["markRead", "mute", "pinChat", "hide"];
const NEVER: OutsideCallAction[] = [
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
];

type Flag = Exclude<keyof OutsideCallFacts, "mode">;
const FLAGS: Flag[] = ["chatPerson", "organizer", "stopped", "external", "outsideOff", "callRunning", "inCall"];

/** Every combination of the facts (someone can only be in a running call). */
function everyFacts(): OutsideCallFacts[] {
  const all: OutsideCallFacts[] = [];
  for (const mode of CHAT_MODES) {
    for (let bits = 0; bits < 2 ** FLAGS.length; bits++) {
      const facts = { mode } as OutsideCallFacts;
      FLAGS.forEach((flag, index) => (facts[flag] = (bits & (1 << index)) !== 0));
      if (!facts.inCall || facts.callRunning) all.push(facts);
    }
  }
  return all;
}

/** Design 3, written out again on purpose. */
function mayRead(f: OutsideCallFacts): boolean {
  if (!f.chatPerson) return false;
  return f.mode !== "in_meeting" || f.inCall || (!f.callRunning && f.organizer);
}
function mayWrite(f: OutsideCallFacts): boolean {
  return mayRead(f) && f.mode === "on" && !f.stopped && !(f.external && f.outsideOff);
}

const base: OutsideCallFacts = {
  chatPerson: true,
  organizer: false,
  mode: "on",
  stopped: false,
  external: false,
  outsideOff: false,
  callRunning: false,
  inCall: false,
};
const with_ = (changes: Partial<OutsideCallFacts>): OutsideCallFacts => ({ ...base, ...changes });

describe("meeting chat outside a call", () => {
  it("TC-F18-01 [AC-F18-01] [AC-F18-02] [AC-F18-03] read and download follow the setting and who is in the call", () => {
    for (const facts of everyFacts()) {
      expect(canOutsideCall("read", facts), JSON.stringify(facts)).toBe(mayRead(facts));
      expect(canOutsideCall("download", facts), JSON.stringify(facts)).toBe(mayRead(facts));
    }
    expect(canOutsideCall("read", with_({ chatPerson: false, organizer: true }))).toBe(false);
    expect(canOutsideCall("read", with_({ mode: "off" }))).toBe(true);
    expect(canOutsideCall("read", with_({ mode: "in_meeting" }))).toBe(false);
    expect(canOutsideCall("read", with_({ mode: "in_meeting", organizer: true }))).toBe(true);
    expect(canOutsideCall("read", with_({ mode: "in_meeting", organizer: true, callRunning: true }))).toBe(false);
    expect(canOutsideCall("read", with_({ mode: "in_meeting", callRunning: true, inCall: true }))).toBe(true);
  });

  it("TC-F18-02 [AC-F18-01] [AC-F18-02] [AC-F18-03] [AC-F18-13] writing needs read, On and a meeting that isn't stopped", () => {
    for (const facts of everyFacts())
      for (const action of WRITES) expect(canOutsideCall(action, facts), action).toBe(mayWrite(facts));
    expect(outsideCallRefusal("send", with_({ mode: "off" }))).toBe("chat_off");
    expect(outsideCallRefusal("send", with_({ mode: "in_meeting", organizer: true }))).toBe("in_meeting_only");
    expect(outsideCallRefusal("send", with_({ stopped: true }))).toBe("cancelled");
    expect(outsideCallRefusal("send", with_({ mode: "in_meeting" }))).toBe("not_found");
    expect(outsideCallRefusal("send", with_({ chatPerson: false }))).toBe("not_found");
    expect(outsideCallRefusal("send", base)).toBeNull();
  });

  it("TC-F18-03 [AC-F18-02] [AC-F18-05] [AC-F18-13] remove, pin and the setting are for organizers", () => {
    for (const facts of everyFacts()) {
      expect(canOutsideCall("deleteAny", facts)).toBe(mayRead(facts) && facts.organizer && !facts.stopped);
      expect(canOutsideCall("pin", facts)).toBe(
        mayRead(facts) && facts.organizer && facts.mode === "on" && !facts.stopped,
      );
      expect(canOutsideCall("setMode", facts)).toBe(facts.chatPerson && facts.organizer && !facts.stopped);
    }
    // With Off, organizers still remove messages (D099) but don't pin.
    expect(canOutsideCall("deleteAny", with_({ organizer: true, mode: "off" }))).toBe(true);
    expect(canOutsideCall("pin", with_({ organizer: true, mode: "off" }))).toBe(false);
    expect(canOutsideCall("deleteAny", with_({ mode: "on" }))).toBe(false);
    // A co-organizer who left the workspace comes in as organizer: false.
    expect(canOutsideCall("setMode", with_({ organizer: false }))).toBe(false);
  });

  it("TC-F18-04 [AC-F18-08] with outside chat off, external people read but don't write; their own settings still work", () => {
    const external = with_({ external: true, outsideOff: true });
    expect(canOutsideCall("read", external)).toBe(true);
    expect(canOutsideCall("download", external)).toBe(true);
    for (const action of WRITES) expect(outsideCallRefusal(action, external), action).toBe("outside_off");
    for (const action of OWN_CHAT) expect(canOutsideCall(action, external), action).toBe(true);
    // Members aren't affected, and outside chat on lets external people write.
    for (const action of WRITES) {
      expect(canOutsideCall(action, with_({ outsideOff: true })), action).toBe(true);
      expect(canOutsideCall(action, with_({ external: true })), action).toBe(true);
    }
    // Own settings follow read.
    for (const facts of everyFacts())
      for (const action of OWN_CHAT) expect(canOutsideCall(action, facts), action).toBe(mayRead(facts));
  });

  it("TC-F18-05 [AC-F18-02] [AC-F18-03] group-only actions are never allowed, not even for the organizer", () => {
    expect(OUTSIDE_CALL_ACTIONS).toEqual(expect.arrayContaining([...NEVER, ...WRITES, ...OWN_CHAT]));
    for (const facts of everyFacts())
      for (const action of NEVER) {
        expect(canOutsideCall(action, facts), action).toBe(false);
        expect(outsideCallRefusal(action, facts), action).toBe("not_found");
      }
  });
});
