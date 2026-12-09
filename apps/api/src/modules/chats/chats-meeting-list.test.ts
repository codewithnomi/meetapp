// Unit tests for a meeting chat's read-only reason in the Chat list (F18 design.md 4.3).
import { describe, expect, it } from "vitest";
import { meetingReason, type MeetingListRow } from "./chats-meeting-list.ts";

const row = (changes: { mode?: string; stopped?: boolean; external?: boolean }): MeetingListRow =>
  ({
    mode: changes.mode ?? "on",
    stopped: changes.stopped ?? false,
    organizer: false,
    member: { external: changes.external ?? false },
  }) as unknown as MeetingListRow;

describe("meeting chat read-only reasons", () => {
  it("TC-F18-06 [AC-F18-02] [AC-F18-03] [AC-F18-08] [AC-F18-13] cancelled first, then the setting, then outside chat for external people only", () => {
    expect(meetingReason(row({}), true)).toBeNull();
    expect(meetingReason(row({ stopped: true, mode: "off" }), true)).toBe("cancelled");
    expect(meetingReason(row({ mode: "off" }), true)).toBe("chat_off");
    expect(meetingReason(row({ mode: "in_meeting" }), true)).toBe("in_meeting_only");
    expect(meetingReason(row({ external: true }), false)).toBe("outside_off");
    // Someone external being in the chat doesn't lock it for members.
    expect(meetingReason(row({ external: false }), false)).toBeNull();
  });
});
