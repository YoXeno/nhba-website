import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Render isolated boundary cases with the project's TypeScript and React installations.
const require = createRequire(import.meta.url);
execFileSync(process.execPath, [
  require.resolve("typescript/bin/tsc"),
  "--target", "ES2020", "--module", "commonjs", "--jsx", "react-jsx",
  "--esModuleInterop", "--skipLibCheck", "--outDir", ".next/cache/component-check",
  "app/league-data/games.tsx", "app/league-data/players.tsx", "app/league-data/tables.tsx",
], { stdio: "inherit" });

const { Schedule, Scores } = require("../.next/cache/component-check/games.js");
const { PlayerDirectory, SchoolRoster } = require("../.next/cache/component-check/players.js");
const { Rankings, Statistics } = require("../.next/cache/component-check/tables.js");

const home = { name: "Home entry", slug: "home" };
const away = { name: "Away entry", slug: "away" };
const game = { id: "test", home, away, round: 1 };
const player = { slug: "test", displayName: "<Player>", school: home, jerseyNumber: "00", position: null };
const ready = (...items) => ({ status: "ready", items });
const render = (view, feed, props) =>
  renderToStaticMarkup(createElement(view, { feed, pending: "Pending", ...props }));

test("each view distinguishes unpublished, loading, error and empty states", () => {
  for (const view of [Schedule, Scores, Rankings, Statistics, PlayerDirectory, SchoolRoster]) {
    const props = { school: home, category: "Points", subject: "Team" };
    assert.equal(render(view, { status: "unpublished" }, props), "Pending");
    assert.match(render(view, { status: "loading" }, props), /role="status".*Loading/);
    assert.match(render(view, { status: "error" }, props), /role="alert"/);
    assert.doesNotMatch(render(view, { status: "error" }, props), /<button/);
    assert.match(render(view, { status: "error", retry() {} }, props), /<button.*Try again/);
    assert.match(render(view, ready(), props), /role="status">No /);
  }
});

test("scheduled times use the supplied offset and never infer a local time", () => {
  const schedule = (tipoff) => render(Schedule, ready({ ...game, tipoff, status: "Scheduled" }));
  for (const time of [null, "invalid", "1970-01-01Z", "1970-01-01T00:00:00"]) {
    assert.match(schedule(time), /Time pending/);
  }
  const markup = schedule("1970-01-01T01:00:00+01:00");
  assert.match(markup, /12:00 AM UTC/);
  assert.match(markup, /href="\/schools\/away"/);
  assert.doesNotMatch(markup, /<b>/);
});

test("scores preserve zero and fail closed on invalid or unverified data", () => {
  const result = { ...game, completedAt: "1970-01-01T00:00:00Z", verified: true, homeScore: 0, awayScore: 1 };
  assert.match(render(Scores, ready(result)), /<b>1<\/b>.*<b>0<\/b>/);
  for (const patch of [{ verified: false }, { verified: undefined }, { homeScore: null }, { awayScore: -1 }, { homeScore: 0.5 }]) {
    const markup = render(Scores, ready({ ...result, ...patch }));
    assert.match(markup, /role="alert"/);
    assert.doesNotMatch(markup, /Final|Home entry/);
  }
});

test("rankings preserve release order, ties and unavailable fields", () => {
  const row = { position: 2, school: home, rating: 0, record: null };
  const rows = ready(row, { ...row, school: away, rating: null });
  const table = render(Rankings, rows);
  assert.match(table, /<td>2<\/td>.*Home entry.*<td>—<\/td><td>0<\/td>.*<td>2<\/td>.*Away entry/);
  assert.doesNotMatch(render(Rankings, rows, { compact: true }), /Record/);
});

test("profiles and school rosters show only public fields and the requested school", () => {
  const profiles = ready({ ...player, internal: "hidden" }, { ...player, slug: "other", displayName: "Other", school: away });
  const directory = render(PlayerDirectory, profiles);
  assert.match(directory, /#00.*&lt;Player&gt;.*Home entry.*Other/);
  assert.doesNotMatch(directory, /hidden/);
  const roster = render(SchoolRoster, profiles, { school: home });
  assert.match(roster, /#00.*&lt;Player&gt;/);
  assert.doesNotMatch(roster, /hidden|Other/);
  assert.match(render(SchoolRoster, ready(player), { school: away }), /No players listed/);
});

test("leaderboards distinguish zero from missing values and announce the category", () => {
  const row = { id: "first", name: "Entry", position: 1, value: 0, unit: "%", games: 1, attempts: 1 };
  const rows = ready(row, { ...row, id: "second", position: null, attempts: 0, value: null });
  const table = render(Statistics, rows, { subject: "Player", category: "Percentage" });
  assert.match(table, /Player leaderboard.*Percentage/);
  assert.match(table, /Games played.*Attempts/);
  assert.match(table, /<td>1<\/td><td>1<\/td><td>0%<\/td>.*<td>—<\/td>.*<td>1<\/td><td>0<\/td><td>N\/A<\/td>/);
});
