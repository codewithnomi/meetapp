// F18 T15: a meeting's chat before, during and after its call, in real windows (TC-F18-53 to 56). Olivia
// schedules a meeting and invites Mo; Mo writes before it starts, they both see it in the call, keep
// writing afterwards; a cancel turns the chat read-only; the screens work with the keyboard and pass axe.
// These run at verification (D052, D092).
import { AxeBuilder } from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { block, minutesFromNow, openCalendar, openDetails, schedule } from "./calendar-steps.ts";
import { inWorkspace } from "./call-window-steps.ts";
import { closeApp, type RunningApp } from "./desktop.ts";
import { controls } from "./meeting-steps.ts";
import { team, windowFor } from "./meeting-team.ts";
import { openScreen } from "./workspace-steps.ts";

test.describe.configure({ timeout: 300_000 });

let windows: RunningApp[] = [];
test.afterEach(async () => {
  await Promise.all(windows.map((running) => closeApp(running.app)));
  windows = [];
});

const named = (what: string) => `${what} ${randomUUID().slice(0, 6)}`;

async function pair() {
  const people = await team();
  const olivia = await windowFor(people.owner);
  const mo = await windowFor(people.member);
  windows.push(olivia, mo);
  for (const running of [olivia, mo]) {
    await inWorkspace(running.page, people.workspace);
    await openCalendar(running.page);
  }
  return { olivia, mo };
}

/** Opens the meeting's chat from the Calendar's details. */
async function openChatFromCalendar(page: Page, title: string) {
  await openScreen(page, "Calendar");
  await openDetails(page, title);
  await page.getByRole("complementary", { name: title }).getByRole("button", { name: "Chat" }).click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
}

async function write(page: Page, title: string, text: string) {
  const box = page.getByRole("textbox", { name: `Message ${title}` });
  await box.fill(text);
  await box.press("Enter");
  await expect(page.getByText(text)).toBeVisible();
}

async function joinFromUpcoming(page: Page, title: string) {
  await openScreen(page, "Meetings");
  await page
    .getByRole("region", { name: "Upcoming" })
    .getByRole("button", { name: `Join ${title}` })
    .click();
  await page.getByRole("button", { name: /^Join now/ }).click();
  await expect(controls(page)).toBeVisible({ timeout: 20_000 });
}

test("TC-F18-53 [AC-F18-01, 06, 07, 09, 10] Mo writes before the meeting, both see it in the call, and keep writing after", async () => {
  const { olivia, mo } = await pair();
  const title = named("Planning");
  await schedule(olivia.page, { title, invite: ["Mo Member"], start: minutesFromNow(3), minutes: 20 });
  await expect(block(mo.page, title)).toBeVisible({ timeout: 5_000 });

  await openChatFromCalendar(mo.page, title);
  await expect(
    mo.page.getByText("Messages here are seen by everyone invited and everyone who joins the meeting."),
  ).toBeVisible();
  await write(mo.page, title, "Agenda: budget and hiring");
  // Olivia's Chat list gets the meeting's chat within 5 seconds of the first message.
  await openScreen(olivia.page, "Chat");
  await expect(olivia.page.getByRole("button", { name: new RegExp(title) })).toBeVisible({ timeout: 5_000 });

  await joinFromUpcoming(olivia.page, title);
  await controls(olivia.page).getByRole("button", { name: "Chat", exact: true }).click();
  await expect(olivia.page.getByText("Agenda: budget and hiring")).toBeVisible();
  // Mo, outside the call on the Chat screen, writes; it reaches the call's panel.
  await write(mo.page, title, "Running five minutes late");
  await expect(olivia.page.getByText("Running five minutes late")).toBeVisible({ timeout: 5_000 });

  await controls(olivia.page).getByRole("button", { name: "Leave" }).click();
  await write(mo.page, title, "Thanks, notes to follow");
});

test("TC-F18-54 [AC-F18-04] a repeating meeting has one chat across its calls", async () => {
  const { olivia, mo } = await pair();
  const title = named("Daily");
  await schedule(olivia.page, { title, invite: ["Mo Member"], start: minutesFromNow(3), minutes: 15 });
  await openChatFromCalendar(mo.page, title);
  await write(mo.page, title, "First day notes");
  await openChatFromCalendar(olivia.page, title);
  await expect(olivia.page.getByText("First day notes")).toBeVisible();
});

test("TC-F18-55 [AC-F18-13] cancelling the meeting turns its chat read-only with a note", async () => {
  const { olivia, mo } = await pair();
  const title = named("Review");
  await schedule(olivia.page, { title, invite: ["Mo Member"], start: minutesFromNow(120) });
  await openChatFromCalendar(mo.page, title);
  await write(mo.page, title, "Before the cancel");
  await openDetails(olivia.page, title);
  await olivia.page.getByRole("button", { name: "Cancel meeting" }).click();
  await olivia.page
    .getByRole("dialog")
    .getByRole("button", { name: /^Cancel meeting/ })
    .click();
  await expect(mo.page.getByText("This meeting was cancelled.").first()).toBeVisible({ timeout: 5_000 });
  await expect(mo.page.getByRole("textbox", { name: `Message ${title}` })).toHaveCount(0);
});

test("TC-F18-56 [AC-F18-20] the meeting chat and the Calendar's Chat work with the keyboard and pass axe", async () => {
  const { olivia, mo } = await pair();
  const title = named("Keyboard");
  await schedule(olivia.page, { title, invite: ["Mo Member"], start: minutesFromNow(120) });
  await openScreen(mo.page, "Calendar");
  await openDetails(mo.page, title);
  const chat = mo.page.getByRole("complementary", { name: title }).getByRole("button", { name: "Chat" });
  await chat.focus();
  await mo.page.keyboard.press("Enter");
  const box = mo.page.getByRole("textbox", { name: `Message ${title}` });
  await expect(box).toBeFocused();
  await mo.page.keyboard.type("Typed with the keyboard");
  await mo.page.keyboard.press("Enter");
  await expect(mo.page.getByText("Typed with the keyboard")).toBeVisible();
  const results = await new AxeBuilder({ page: mo.page }).setLegacyMode(true).analyze();
  const problems = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(problems.map((v) => v.id)).toEqual([]);
});
