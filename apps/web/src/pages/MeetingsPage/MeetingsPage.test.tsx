// MeetingsPage with a stubbed backend: TC-F02-90 (AC-F02-45), the loading and error states of Meet now,
// Get link and Join a meeting.
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeAuth, PAT, renderWithApp } from "../../features/auth/fake-auth.tsx";
import { never } from "../../features/meetings/fake-visit.ts";
import { useChatCall } from "../../features/calls/index.ts";
import { useVisit } from "../../features/meetings/index.ts";
import { CurrentWorkspaceProvider } from "../../features/workspaces/index.ts";
import { fakeApi, IDS, json, refuse } from "../../features/workspaces/fake-api.ts";
import { MeetingsPage } from "./MeetingsPage.tsx";

const MEETINGS = `POST /api/v1/workspaces/${IDS.aria}/meetings`;
const offline = async (): Promise<Response> => {
  throw new TypeError("Failed to fetch");
};

beforeEach(() => installFakeAuth(PAT));
afterEach(() => vi.unstubAllGlobals());

function open() {
  renderWithApp(
    <CurrentWorkspaceProvider>
      <MeetingsPage onNavigate={vi.fn()} onPreJoin={vi.fn()} />
    </CurrentWorkspaceProvider>,
  );
}

describe("TC-F02-90 Meetings page loading and error states", () => {
  it("TC-F02-90 [AC-F02-45] Meet now shows a waiting state while the meeting is made", async () => {
    fakeApi({ [MEETINGS]: never });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Meet now" }));
    expect(await screen.findByText("Starting the meeting")).toBeInTheDocument();
  });

  it("TC-F02-90 [AC-F02-45] Meet now that can't reach MeetApp says so, with Retry", async () => {
    fakeApi({ [MEETINGS]: offline });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Meet now" }));
    expect(await screen.findByText("Can't reach MeetApp. Check your connection.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("TC-F02-90 [AC-F02-45] Get link shows a waiting state while the link is made", async () => {
    fakeApi({ [MEETINGS]: never });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Get link" }));
    expect(await screen.findByText("Making the link")).toBeInTheDocument();
  });

  it("TC-F02-90 [AC-F02-45] Join a meeting shows a waiting state, then the not-found text under the field", async () => {
    const api = fakeApi({ "POST /api/v1/meeting-lookups": never });
    open();
    await userEvent.click(await screen.findByRole("radio", { name: "Link" }));
    await userEvent.type(screen.getByLabelText("Meeting link"), "https://x.test/m/aaaaaaaaaaaaaaaaaaaaaa");
    await userEvent.click(screen.getByRole("button", { name: /^Join$/ }));
    expect(await screen.findByText("Finding the meeting")).toBeInTheDocument();
    expect(api.callsTo("POST", "/api/v1/meeting-lookups")).toHaveLength(1);
  });

  it("TC-F02-90 [AC-F02-45] a wrong link shows the same words as everywhere", async () => {
    fakeApi({ "POST /api/v1/meeting-lookups": () => refuse("MEETING_NOT_FOUND", 404) });
    open();
    await userEvent.click(await screen.findByRole("radio", { name: "Link" }));
    await userEvent.type(screen.getByLabelText("Meeting link"), "nonsense");
    await userEvent.click(screen.getByRole("button", { name: /^Join$/ }));
    expect(
      await screen.findByText("We couldn't find that meeting. Check the link, or the ID and passcode."),
    ).toBeInTheDocument();
  });
});

describe("Meetings during a call (F17)", () => {
  afterEach(() => useVisit.getState().end());

  it("TC-F17-22 [AC-F17-08] says which call the person is in, and Go back shows it full", async () => {
    fakeApi({});
    useVisit.getState().start({
      attendanceId: "00000000-0000-4000-8000-000000000001",
      status: "admitted",
      title: "Design review",
      group: "member",
      ticket: "t",
    });
    const onBackToCall = vi.fn();
    renderWithApp(
      <CurrentWorkspaceProvider>
        <MeetingsPage onNavigate={vi.fn()} onPreJoin={vi.fn()} onBackToCall={onBackToCall} />
      </CurrentWorkspaceProvider>,
    );
    expect(await screen.findByText("You're in Design review")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(onBackToCall).toHaveBeenCalledWith("/meeting/call");
  });

  it("TC-F17-22 [AC-F17-08] without a call there is no such note", async () => {
    fakeApi({});
    open();
    expect(await screen.findByRole("heading", { name: "Meetings" })).toBeInTheDocument();
    expect(screen.queryByText(/You're in/)).toBeNull();
  });
});

describe("TC-F13-38 the Upcoming card", () => {
  // Today's starts in a minute (so it hasn't ended whenever the test runs); the others at noon.
  const day = (offset: number) => {
    const now = new Date();
    if (offset === 0) return new Date(now.getTime() + 60_000).toISOString();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12).toISOString();
  };
  const occurrence = (title: string, offset: number, canJoin = false) => ({
    meetingId: "00000000-0000-4000-8000-0000000000b1",
    originalStart: day(offset),
    startsAt: day(offset),
    endsAt: new Date(Date.parse(day(offset)) + 60_000).toISOString(),
    allDay: false,
    title,
    organizer: { id: "00000000-0000-4000-8000-0000000000aa", name: "Olivia Owner" },
    repeats: false,
    myAnswer: "accepted",
    canJoin,
  });
  const CALENDAR = `/api/v1/workspaces/${IDS.aria}/calendar`;

  it("TC-F13-38 [AC-F13-23] shows today's and tomorrow's, with Join when allowed and View calendar", async () => {
    const onNavigate = vi.fn();
    const list = [occurrence("Later one", 2), occurrence("Tomorrow plan", 1), occurrence("Today sync", 0, true)];
    fakeApi({ [CALENDAR]: () => json({ occurrences: list, truncated: false }) });
    renderWithApp(
      <CurrentWorkspaceProvider>
        <MeetingsPage onNavigate={onNavigate} onPreJoin={vi.fn()} />
      </CurrentWorkspaceProvider>,
    );
    const upcoming = await screen.findByRole("region", { name: "Upcoming" });
    const titles = [...upcoming.querySelectorAll("li")].map((li) => li.textContent);
    expect(titles).toHaveLength(2);
    expect(titles[0]).toMatch(/^Today sync.*Today · /);
    expect(titles[1]).toMatch(/^Tomorrow plan.*Tomorrow · /);
    expect(screen.getByRole("button", { name: "Join Today sync" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join Tomorrow plan" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View calendar" }));
    expect(onNavigate).toHaveBeenCalledWith("calendar");
  });

  it("TC-F13-38 [AC-F13-23] with none, there's no Upcoming card", async () => {
    fakeApi({ [CALENDAR]: () => json({ occurrences: [occurrence("Later one", 2)], truncated: false }) });
    open();
    expect(await screen.findByRole("button", { name: "Meet now" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Upcoming" })).not.toBeInTheDocument();
  });

  it("TC-F13-38 [AC-F13-23] while loading, a spinner (T-fix-7)", async () => {
    fakeApi({ [CALENDAR]: never });
    open();
    expect(await screen.findByText("Loading upcoming meetings")).toBeInTheDocument();
  });

  it("TC-F13-38 [AC-F13-23] on failure, a note with Reload (T-fix-7)", async () => {
    fakeApi({ [CALENDAR]: () => refuse("INTERNAL", 500) });
    open();
    expect(await screen.findByText("Upcoming meetings couldn't load.", {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload upcoming" })).toBeInTheDocument();
  });
});

describe("recent meetings (F18)", () => {
  it("TC-F18-49 [AC-F18-01] Open chat shows the meeting's chat on the Chat screen", async () => {
    const chat = "00000000-0000-4000-8000-0000000000c9";
    fakeApi({
      "/api/v1/me/meeting-chats": () =>
        json({
          meetings: [
            {
              id: "00000000-0000-4000-8000-0000000000e9",
              workspaceId: IDS.aria,
              title: "Weekly planning",
              lastJoinedAt: "2026-12-01T10:00:00.000Z",
              organizer: false,
              conversationId: chat,
            },
          ],
        }),
    });
    const onNavigate = vi.fn();
    renderWithApp(
      <CurrentWorkspaceProvider>
        <MeetingsPage onNavigate={onNavigate} onPreJoin={vi.fn()} />
      </CurrentWorkspaceProvider>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Open chat of Weekly planning" }));
    expect(onNavigate).toHaveBeenCalledWith("chat");
    expect(useChatCall.getState().takeBackTo()).toBe(chat);
  });
});
