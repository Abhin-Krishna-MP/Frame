import { test, expect, type APIRequestContext } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { characterArtwork } from "../lib/character-artwork";
import { type Event, type PublicEvent, type Workspace } from "../lib/model";

const password = randomBytes(18).toString("hex");
const adminEmail = "organiser@example.com";
const judgeEmail = "juror@example.com";
const secondEmail = "observer@example.com";
const origin = "http://localhost:3198";
const date = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const post = (request: APIRequestContext, action: string, data: unknown) =>
  request.post("/api/" + action, { headers: { origin }, data });

test("competition lifecycle preserves private data and enforces role and time boundaries", async ({ page, browser, playwright }) => {
  await page.goto("/");
  const preview = await page.screenshot();
  await expect(page.getByRole("link", { name: "Register Team", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Team Sign In", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ten Character Pairs. One Mission." })).toBeVisible();
  await page.getByRole("link", { name: "Explore Challenges" }).click();
  await page.getByRole("link", { name: /Chandra × Biju/ }).click();
  await page.getByRole("link", { name: "Open Team Workspace" }).click();
  await page.getByRole("link", { name: /Register a team/ }).click();
  await page.getByLabel("Team name").fill("Orbital Studio");
  await page.getByLabel("Team leader", { exact: true }).fill("Ada Rao");
  await page.getByLabel("Contact email").fill("orbital@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Add Member", exact: true }).click();
  await page.getByLabel("Member 1 name").fill("Sam Nair");
  await page.getByRole("button", { name: "Add Member", exact: true }).click();
  await page.getByLabel("Member 2 name").fill("Temporary teammate");
  await page.getByRole("button", { name: "Remove member 2" }).click();
  await page.getByLabel("Team description").fill("Three years of building web tools together.");
  await page.getByRole("button", { name: "Register Team" }).click();
  await expect(page.getByRole("heading", { name: "Character Draw" })).toBeVisible();
  await page.getByRole("link", { name: "Manage Team Members" }).click();
  await expect(page.getByLabel("Member 1 name")).toHaveValue("Sam Nair");
  await page.getByRole("button", { name: "Save Team", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Team information updated.");
  await page.getByRole("button", { name: "Sign Out" }).click();
  await page.getByRole("link", { name: "Team Sign In", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill("orbital@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Character Draw" })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let releaseRefresh!: () => void;
  const heldRefresh = new Promise<void>(resolve => { releaseRefresh = resolve; });
  let refreshStarted = false;
  await page.route("**/api/workspace", async route => {
    refreshStarted = true;
    await heldRefresh;
    await route.continue();
  });
  const assignment = page.locator(".wheel-result");
  try {
    await page.getByRole("button", { name: "Spin the Wheel" }).click();
    await expect(page.locator(".wheel-disc")).toHaveAttribute("style", /rotate\(\d{4}deg\)/);
    await expect.poll(() => refreshStarted).toBe(true);
    await expect(assignment).toBeVisible();
  } finally {
    releaseRefresh();
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  const drawn: Workspace = await (await page.request.get("/api/workspace")).json();
  expect(Object.values(characterArtwork)).toContain(drawn.team?.selected);
  await page.reload();
  await expect(assignment.getByRole("heading", { name: drawn.assignedChallenge!.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Spin the Wheel" })).toHaveCount(0);
  await page.getByRole("link", { name: "Start Submission" }).click();
  await expect(page.getByRole("heading", { name: "Project submission" })).toBeVisible();
  await expect(page.getByLabel("Assigned character pair")).toHaveValue(drawn.assignedChallenge!.name);

  await page.getByLabel("Project title").fill("Flight Ledger");
  await page.getByLabel("Character inspiration").fill("Plan a route between two worlds.");
  await page.getByLabel("Project description").fill("An expedition planner for fictional crews.");
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByRole("status")).toHaveText("Draft saved.");
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Flight Ledger");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Git commit hash").fill("1a2b3c4");
  await page.getByLabel("Additional screenshots", { exact: true }).setInputFiles({ name: "detail.png", mimeType: "image/png", buffer: preview });
  await expect(page.getByRole("img", { name: "Additional screenshots 1" })).toBeVisible();
  await page.getByLabel("Live website URL").fill("https://example.com/flight-ledger");
  await page.getByLabel("GitHub repository URL").fill("https://github.com/orbital-studio/flight-ledger");
  await page.getByLabel("Technologies used").fill("Next.js, TypeScript");
  await page.getByLabel("Judge-only access instructions").fill("Private rehearsal instructions");
  await page.getByLabel("Website thumbnail", { exact: true }).setInputFiles({ name: "frame.png", mimeType: "image/png", buffer: preview });
  await expect(page.getByRole("img", { name: "Website thumbnail 1" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /I have read and agree/ }).check();
  await page.getByRole("button", { name: "Submit Final Project" }).click();
  await expect(page.getByRole("heading", { name: "Submission confirmation" })).toBeVisible();

  const teamView: Workspace = await (await page.request.get("/api/workspace")).json();
  const entry = teamView.entry!;
  expect((await post(page.request, "submission", { project: { ...entry.finalData!, repo: "" }, final: true, updatedAt: entry.updatedAt })).status()).toBe(400);
  expect((await post(page.request, "submission", { project: { ...entry.finalData!, repo: "https://gitlab.com/orbital/repo" }, final: true, updatedAt: entry.updatedAt })).status()).toBe(400);
  const differentPair = Object.values(characterArtwork).find(slug => slug !== drawn.team?.selected)!;
  expect((await post(page.request, "submission", { project: { ...entry.finalData!, challenge: differentPair }, final: false })).status()).toBe(409);
  expect(entry.finalData?.commit).toBe("1a2b3c4");
  expect(entry.finalData?.screenshots).toHaveLength(1);
  expect((await post(page.request, "submission", { project: { ...entry.finalData!, repo: "https://github.com/" }, final: true })).status()).toBe(400);
  const thumbnail = entry.finalData!.thumbnail;
  const stranger = await playwright.request.newContext({ baseURL: origin });
  expect((await stranger.get("/api/workspace")).status()).toBe(401);
  expect((await post(stranger, "spin", {})).status()).toBe(401);
  expect((await stranger.get("/api/gallery/" + entry.id)).status()).toBe(404);
  expect((await stranger.get("/api/media/" + thumbnail)).status()).toBe(404);
  expect(await (await stranger.get("/api/gallery")).json()).toEqual({ open: false, projects: [] });
  expect((await post(page.request, "admin-announce", { title: "Not permitted", message: "test" })).status()).toBe(403);
  expect((await page.request.post("/api/spin", { data: {}, headers: { origin: "https://example.com" } })).status()).toBe(403);

  expect((await post(page.request, "submission", { project: entry.finalData, final: true, updatedAt: entry.updatedAt })).status()).toBe(200);
  const revision = { ...entry.finalData!, title: "Flight Ledger II" };
  expect((await post(page.request, "submission", { project: revision, final: true, updatedAt: entry.updatedAt })).status()).toBe(200);
  const updated: Workspace = await (await page.request.get("/api/workspace")).json();
  expect(updated.revisions).toHaveLength(2);
  expect(updated.entry?.id).toBe(entry.id);
  expect((await post(page.request, "submission", { project: entry.finalData, final: false, updatedAt: entry.updatedAt })).status()).toBe(409);

  const repeatedFinals = await Promise.all([1, 2].map(() => post(page.request, "submission", {
    project: updated.entry!.finalData, final: true, updatedAt: entry.updatedAt
  })));
  expect(repeatedFinals.map(response => response.status())).toEqual([200, 200]);
  const competingDrafts = await Promise.all(["Draft in tab A", "Draft in tab B"].map(description => post(page.request, "submission", {
    project: { ...revision, description }, final: false, updatedAt: updated.entry!.updatedAt
  })));
  expect(competingDrafts.map(response => response.status()).sort()).toEqual([200, 409]);
  const saved: Workspace = await (await page.request.get("/api/workspace")).json();
  expect(saved.entry?.id).toBe(entry.id);
  expect(saved.entry?.finalData?.title).toBe(revision.title);
  expect(saved.revisions).toHaveLength(2);
  expect((await post(stranger, "login", { email: { $ne: null }, password })).status()).toBe(400);

  expect((await post(stranger, "register", { account: { email: secondEmail, password }, team: { name: "Observer Team", leader: "Test Observer", members: [], institution: "" } })).status()).toBe(201);
  expect((await stranger.get("/api/media/" + thumbnail)).status()).toBe(404);
  const otherTeam: Workspace = await (await stranger.get("/api/workspace")).json();
  expect(otherTeam.entry).toBeUndefined();
  expect((await post(stranger, "submission", { project: revision, final: false })).status()).toBe(409);
  expect((await post(stranger, "register", { account: { email: "another@example.com", password }, team: { name: "observer team", leader: "Another Team", members: [], institution: "" } })).status()).toBe(409);

  execFileSync(process.execPath, ["--import", "tsx", "scripts/admin.ts"], { env: { ...process.env, MONGODB_URI: process.env.MONGODB_TEST_URI, MONGODB_DB: process.env.FRAME_TEST_DB, FRAME_ADMIN_EMAIL: adminEmail, FRAME_ADMIN_PASSWORD: password } });
  const adminBrowser = await browser.newContext();
  const organiser = await adminBrowser.newPage();
  await organiser.goto("/login");
  await organiser.getByLabel("Email").fill(adminEmail);
  await organiser.getByLabel("Password").fill(password);
  await organiser.getByRole("button", { name: "Sign In" }).click();
  await expect(organiser.getByRole("heading", { name: "Competition Control." })).toBeVisible();
  const adminTabs = organiser.getByRole("navigation", { name: "Workspace sections" }).getByRole("link");
  await expect(adminTabs).toHaveText(["Timeline", "Submissions", "Teams"]);
  await expect(organiser.getByLabel("Registration opens")).toBeVisible();
  const newClose = new Date(date(44));
  newClose.setSeconds(0, 0);
  const localClose = await organiser.evaluate(timestamp => {
    const value = new Date(timestamp);
    return new Date(timestamp - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }, newClose.getTime());
  await organiser.getByLabel("Registration closes").fill(localClose);
  await organiser.getByRole("button", { name: "Save Timeline" }).click();
  await expect(organiser.getByRole("status")).toHaveText("Timeline saved.");
  const savedTimeline: Workspace = await (await organiser.request.get("/api/workspace")).json();
  expect(savedTimeline.admin?.event.registrationClose).toBe(newClose.toISOString());
  await organiser.getByRole("link", { name: "Submissions", exact: true }).click();
  await organiser.getByText("Flight Ledger II", { exact: true }).click();
  await expect(organiser.getByText("Private rehearsal instructions")).toBeVisible();
  await expect(organiser.getByText("Three years of building web tools together.")).toBeVisible();
  await expect(organiser.getByText("Sam Nair")).toBeVisible();
  await organiser.getByRole("link", { name: "Manage Orbital Studio" }).click();
  const teamRecord = organiser.locator(".workspace-record").filter({ has: organiser.getByText("Orbital Studio", { exact: true }) });
  await expect(teamRecord).toHaveAttribute("open", "");
  await teamRecord.getByRole("button", { name: "Add Member", exact: true }).click();
  await teamRecord.getByLabel("Member 2 name").fill("Priya Das");
  await teamRecord.getByRole("button", { name: "Save Team" }).click();
  await expect(organiser.getByRole("status")).toHaveText("Team updated.");
  const teamAfterAdminEdit: Workspace = await (await page.request.get("/api/workspace")).json();
  expect(teamAfterAdminEdit.team?.members).toEqual(["Sam Nair", "Priya Das"]);
  expect(teamAfterAdminEdit.team?.selected).toBe(drawn.team?.selected);

  expect((await post(organiser.request, "admin-judge-create", { email: judgeEmail, password })).status()).toBe(200);
  const judgeSetup: Workspace = await (await organiser.request.get("/api/workspace")).json();
  expect((await post(organiser.request, "admin-assign", {
    judge: judgeSetup.admin!.judges.find(item => item.email === judgeEmail)!.id, entry: entry.id, assigned: true
  })).status()).toBe(200);
  const control: Workspace = await (await organiser.request.get("/api/workspace")).json();
  const original = control.admin!.event;
  const challenge = control.challenges.find(item => item.slug === "stephen-nedumpally-kunjali-marakkar")!;
  expect((await post(organiser.request, "admin-challenge", { ...challenge, hidden: true })).status()).toBe(200);
  const hiddenChallenge = await page.request.get("/challenges/stephen-nedumpally-kunjali-marakkar");
  expect(await hiddenChallenge.text()).not.toContain(challenge.scenario);
  expect((await post(organiser.request, "admin-challenge", challenge)).status()).toBe(200);
  const history = await post(organiser.request, "admin-history", { entry: entry.id });
  expect((await history.json()).map((record: { version: number }) => record.version)).toEqual([2, 1]);

  const observer = otherTeam.team!;
  expect((await post(organiser.request, "admin-event", { event: { ...original, submissionsEnabled: false }, confirm: true })).status()).toBe(200);
  const beforeSubmissions: Workspace = await (await stranger.get("/api/workspace")).json();
  expect(beforeSubmissions.editable).toBe(false);
  expect(beforeSubmissions.teamProfileEditable).toBe(true);
  expect((await post(stranger, "team", { ...observer, members: ["Early teammate"] })).status()).toBe(200);
  const extended = { ...original, deadline: date(-4), galleryAt: date(3), judgingAt: date(4), judgingClose: date(6), resultsAt: date(7), galleryEnabled: false };
  expect((await post(organiser.request, "admin-event", { event: extended, confirm: true })).status()).toBe(200);
  expect((await post(stranger, "spin", {})).status()).toBe(409);
  expect((await post(organiser.request, "admin-team", {
    id: observer.id, team: observer, active: true, exceptionUntil: date(1)
  })).status()).toBe(200);
  const concurrentSpins = await Promise.all([post(stranger, "spin", {}), post(stranger, "spin", { challenge: differentPair })]);
  expect(concurrentSpins.map(response => response.status())).toEqual([200, 200]);
  const draws = await Promise.all(concurrentSpins.map(response => response.json()));
  expect(draws[0]).toEqual(draws[1]);
  expect(Object.values(characterArtwork)).toContain(draws[0].slug);

  const judging: Event = { ...original, deadline: date(-3), galleryAt: date(-2), judgingAt: date(-1), judgingClose: date(3), resultsAt: date(4), galleryEnabled: false };
  expect((await post(organiser.request, "admin-event", { event: judging, confirm: false })).status()).toBe(400);
  expect((await post(organiser.request, "admin-event", { event: judging, confirm: true })).status()).toBe(200);
  expect((await post(page.request, "submission", { project: revision, final: true })).status()).toBe(409);
  await page.reload();
  await expect(page.getByText("This submission is read-only.")).toBeVisible();

  const judgeContext = await browser.newContext();
  const juror = await judgeContext.newPage();
  await juror.goto("/login");
  await juror.getByLabel("Email").fill(judgeEmail);
  await juror.getByLabel("Password").fill(password);
  await juror.getByRole("button", { name: "Sign In" }).click();
  await expect(juror.getByRole("heading", { name: "Judging Room." })).toBeVisible();
  await juror.getByText("Flight Ledger II", { exact: true }).click();
  await expect(juror.getByText("Private rehearsal instructions")).toBeVisible();
  await juror.getByLabel("Creativity (out of 25)").fill("20");
  await juror.getByRole("button", { name: "Save Evaluation Draft" }).click();
  await expect(juror.getByRole("status")).toHaveText("Evaluation draft saved.");
  await juror.getByLabel("Functionality (out of 30)").fill("27");
  await juror.getByLabel("UI/UX design (out of 25)").fill("24");
  await juror.getByLabel("Problem-solving (out of 20)").fill("18");
  await juror.getByRole("button", { name: "Submit Evaluation" }).click();
  await expect(juror.getByRole("status")).toHaveText("Evaluation submitted.");
  expect((await post(juror.request, "admin-award", { key: "winner", entry: entry.id })).status()).toBe(403);
  expect((await post(organiser.request, "admin-award", { key: "winner", entry: entry.id })).status()).toBe(200);
  const privateResult: PublicEvent = await (await stranger.get("/api/event")).json();
  expect(privateResult.awards[0].project).toBeUndefined();
  await organiser.goto("/workspace?section=ceremony");
  await organiser.getByRole("button", { name: "Reveal Winner" }).click();
  await expect(organiser.getByRole("heading", { name: "Flight Ledger II" })).toBeVisible();
  expect((await (await stranger.get("/api/event")).json()).awards[0].project).toBeUndefined();

  await organiser.goto("/workspace?section=submissions");
  await organiser.getByRole("button", { name: "Publish Gallery", exact: true }).click();
  await expect(organiser.getByRole("status")).toHaveText("Gallery published.");
  const gallery = await (await stranger.get("/api/gallery")).json();
  expect(gallery.projects).toHaveLength(1);
  expect(gallery.projects[0]).toMatchObject({ title: "Flight Ledger II", team: "Orbital Studio" });
  expect(JSON.stringify(gallery)).not.toContain("Private rehearsal instructions");
  expect(JSON.stringify(gallery)).not.toContain("orbital@example.com");
  expect(JSON.stringify(gallery)).not.toContain("Priya Das");
  expect((await stranger.get("/api/media/" + thumbnail)).status()).toBe(200);
  await organiser.getByText("Flight Ledger II", { exact: true }).click();
  await organiser.getByRole("button", { name: "Hide from Gallery" }).click();
  await expect(organiser.getByRole("status")).toHaveText("Gallery visibility updated.");
  expect((await stranger.get("/api/gallery/" + entry.id)).status()).toBe(404);
  await organiser.getByRole("button", { name: "Include in Gallery" }).click();
  await expect(organiser.getByRole("status")).toHaveText("Gallery visibility updated.");
  expect((await stranger.get("/api/gallery/" + entry.id)).status()).toBe(200);
  await page.goto("/gallery");
  await expect(page.getByRole("link", { name: "GitHub Repo" })).toHaveAttribute("href", "https://github.com/orbital-studio/flight-ledger");
  await page.getByRole("searchbox", { name: "Search projects" }).fill("no-match");
  await expect(page.getByText("No projects match those filters.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search projects" }).fill("Flight");
  await page.getByRole("link", { name: "Explore Project" }).click();
  await expect(page.getByRole("heading", { name: "Flight Ledger II" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Launch Website" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("img", { name: "Project screenshot 1" })).toBeVisible();
  await expect(page.getByText("1a2b3c4", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub Repository" })).toHaveAttribute("href", "https://github.com/orbital-studio/flight-ledger");
  await expect.poll(async () => ((await (await stranger.get("/api/event")).json()) as PublicEvent).stats.views).toBe(1);

  const finished = { ...judging, galleryEnabled: true, judgingClose: date(-.5), resultsAt: date(-.25), resultsPublished: true };
  expect((await post(organiser.request, "admin-event", { event: finished, confirm: true })).status()).toBe(409);
  expect((await post(organiser.request, "admin-event", { event: { ...finished, resultsPublished: false }, confirm: true })).status()).toBe(200);
  const roadmapPage = await page.context().newPage();
  await roadmapPage.goto("/");
  const winnersAct = roadmapPage.getByRole("button", { name: /Winners Announcement/ });
  await expect(winnersAct).toContainText("Upcoming");
  expect((await post(organiser.request, "admin-event", { event: finished, confirm: true })).status()).toBe(200);
  await expect(async () => {
    await roadmapPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(winnersAct).toHaveAttribute("aria-current", "step", { timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await roadmapPage.close();
  const result: PublicEvent = await (await stranger.get("/api/event")).json();
  expect(result.awards[0].project?.title).toBe("Flight Ledger II");
  const results: Workspace = await (await organiser.request.get("/api/workspace")).json();
  expect(results.admin?.entries[0].average).toBe(89);
  expect(results.admin?.audit.length).toBeGreaterThan(5);
  await page.goto("/awards");
  await expect(page.getByRole("heading", { name: "Flight Ledger II" })).toBeVisible();
  await page.getByRole("link", { name: "Ceremony Mode" }).click();
  await page.getByRole("button", { name: "Reveal Winner" }).click();
  await expect(page.getByRole("heading", { name: "Flight Ledger II" })).toBeVisible();
  expect((await post(organiser.request, "admin-team", { id: observer.id, team: observer, active: false, exceptionUntil: "" })).status()).toBe(200);
  expect((await stranger.get("/api/workspace")).status()).toBe(401);
  await stranger.dispose();
  await adminBrowser.close();
  await judgeContext.close();
});
