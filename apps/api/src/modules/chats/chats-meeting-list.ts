// Meeting chats in the Chat list (F18 design.md 4.3): rows from the chat people, with the read-only reason
// the meeting's rules give (not F14's, which would lock the chat when anyone external is in it).
import type { ReadOnlyReason } from "@meetapp/contracts";
import type { ChatsMeetingRepository } from "./chats-meeting.repository.ts";

export type MeetingListRow = Awaited<ReturnType<ChatsMeetingRepository["listRows"]>>[number];

/** Why the person can't write in this meeting chat now, or null (AC-F18-02, 03, 08, 13). */
export function meetingReason(row: MeetingListRow, outsideAllowed: boolean): ReadOnlyReason | null {
  if (row.stopped) return "cancelled";
  if (row.mode === "off") return "chat_off";
  if (row.mode === "in_meeting") return "in_meeting_only";
  if (row.member.external && !outsideAllowed) return "outside_off";
  return null;
}
