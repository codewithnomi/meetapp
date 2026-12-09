// A meeting chat on the Chat screen (F18 T12; design.md 1; AC-F18-01, 02, 03, 07, 13): it opens like a
// chat with the meeting's rules: the empty hint, the read-only notes, pin/mute/hide only, organizers'
// Remove, and no polls or member list outside a call.
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeAuth, PAT, renderWithApp } from "../../features/auth/fake-auth.tsx";
import { useChatCall } from "../../features/calls/index.ts";
import { fakeApi, IDS, json } from "../../features/workspaces/fake-api.ts";
import { CurrentWorkspaceProvider } from "../../features/workspaces/index.ts";
import { ChatsPage } from "./ChatsPage.tsx";

const CHAT = "00000000-0000-4000-8000-0000000000c7";
const MEETING = "00000000-0000-4000-8000-0000000000e7";
const LIST = `/api/v1/workspaces/${IDS.aria}/conversations`;

const meetingChat = (changes: object = {}) => ({
  id: CHAT,
  kind: "meeting",
  meetingId: MEETING,
  title: "Weekly planning",
  people: [],
  status: null,
  lastMessage: null,
  unread: 0,
  mentioned: false,
  pinned: false,
  muted: false,
  readOnly: false,
  readOnlyReason: null,
  request: null,
  ...changes,
});

beforeEach(() => installFakeAuth(PAT));
afterEach(() => vi.unstubAllGlobals());

function openWith(item: object) {
  const api = fakeApi({
    [LIST]: () => json({ conversations: [item], unreadChats: 0 }),
    "/api/v1/me/chat-requests": () => json({ requests: [] }),
    [`/api/v1/conversations/${CHAT}/messages`]: () => json({ messages: [], hasMore: false, pinned: [] }),
    [`/api/v1/conversations/${CHAT}/pins`]: () => json({ pinned: [] }),
  });
  useChatCall.getState().openChat(CHAT);
  renderWithApp(
    <CurrentWorkspaceProvider>
      <ChatsPage onNavigate={vi.fn()} />
    </CurrentWorkspaceProvider>,
  );
  return api;
}

describe("a meeting chat on the Chat screen", () => {
  it("TC-F18-46 [AC-F18-01] [AC-F18-07] an empty meeting chat says who sees it, with the message box ready", async () => {
    const api = openWith(meetingChat());
    expect(
      await screen.findByText("Messages here are seen by everyone invited and everyone who joins the meeting."),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Weekly planning/ })).toBeInTheDocument();
    // Meeting chats have no member list (D099): it isn't asked for.
    expect(api.callsTo("GET", `/api/v1/conversations/${CHAT}/members`)).toHaveLength(0);
  });

  it.each([
    ["chat_off", "Chat is turned off for this meeting."],
    ["in_meeting_only", "Chat is limited to the meeting."],
    ["cancelled", "This meeting was cancelled."],
  ])(
    "TC-F18-46 [AC-F18-02] [AC-F18-03] [AC-F18-13] read-only (%s): its note shows instead of the message box",
    async (reason, text) => {
      openWith(meetingChat({ readOnly: true, readOnlyReason: reason }));
      expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
      expect(screen.queryByRole("textbox", { name: /Weekly planning/ })).not.toBeInTheDocument();
    },
  );

  it("TC-F18-47 [AC-F18-09] the menu has pin, mute and hide only; no call buttons", async () => {
    openWith(meetingChat());
    await screen.findByRole("heading", { level: 2, name: "Weekly planning" });
    await userEvent.click(screen.getByRole("button", { name: "More for this chat" }));
    const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["Pin", "Mute", "Hide"]);
    expect(screen.queryByRole("button", { name: /Video call|Audio call/ })).not.toBeInTheDocument();
  });
});
