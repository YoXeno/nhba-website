# Competition and results handoff

## Rollout checklist

1. Reconcile hosted migration history and review `20261217223239_game_review.sql` before deploying the reporting UI. It adds rejection notes, resubmission and suspension service safeguards. Do not replay historical migrations or start a production season for testing.
2. Native username exports match the supplied 12-player sample (120–135). Confirm whether real interruption files contain incremental or cumulative statistics. Only nonoverlapping segments can be combined. Native compatibility is unconfirmed. Final scores come from validated lines. The existing RPC requires original exports.
3. In a development season with two linked heads and five eligible signed players on each side, open **Game reports** in /coach. Propose a time, confirm as the other coach and start at tipoff. Preview and submit, then use **Game reports** in /staff as independent staff. Reject with a coach-visible reason, resubmit changed files on the frozen roster, approve and check both portals. Repeat with a documented correction. A live authenticated run remains outstanding.

Read-only hosted preflight on December 18 confirmed the two previously recorded migrations, zero seasons and games, and all league controls closed. The original game-state constraint, result command, roster function and suspension view exist. The new `rejection_note` column is absent, so the game-review migration must precede the reporting UI release. The local upgrade test passed against a populated pre-release fixture. No hosted migration was applied during verification.

The portal uses same-origin JSON POSTs to `/api/results`. The `assigned` action derives the school from live access and returns the active schedule. The `preview` action takes the same game, version and exports as `submit`, without writing a result. Submission revalidates the original strings against the frozen roster. Browser roles have no direct RPC access.

Targeted checks passed for TypeScript, lint, simulated desktop and mobile uploads, route permissions, duplicate protection, eligibility and the approval boundary. To rerun the focused automated tests, use `node --test --test-name-pattern="one season|interruptions|assigned games|unprivileged sessions" scripts/check-competition.mjs scripts/check-role-routes.mjs`.

## Season and publication

Staff POST to `/api/competition` with `action: "initialize"` and a positive integer `season`. Initialization validates the field and persists the opening release, then schedules 224 regular games without dates. Repeating initialization leaves those rows intact. A future season requires an archived predecessor and a full returning field. Staff close a completed week with `action: "close"`, `season` and `week`. There is no automatic closure.

Leadership can perform these actions from **Game reports** in `/staff`. The current season and next week are determined by the server. The interface requires explicit confirmation before initializing a season or publishing a weekly release.

`GET /api/rankings?scope=national` returns `release` (season, week and publishedAt) and ordered `items` (school name and slug, position, record, rating). A missing release yields null and an empty array. Initial releases use week zero. Equal ratings use the persisted opening position for deterministic display. Only closed weeks are published. A disputed week and later releases are withheld. Corrections rebuild the public values while preserving the actual opening tiers for SOS. Internal Elo remains unrounded. Staff should review the equal-rating convention before the first release.

The schedule and homepage use `GET /api/games` for the active season and published scores. Game detail uses `GET /api/games?game=<uuid>` and includes approved box-score lines when available. `GET /api/games?view=stats` returns verified season totals with optional region and division filters. The public player detail page aggregates approved game logs across seasons. The championships page follows assigned regional and national games, derives qualifiers from regional finalists, and withholds inconsistent advancement until review. Tournament seeding, automatic assignment and season archival still require an agreed operational workflow.

## Result actions

POST to `/api/results` with a game UUID in `game` and `action: "context"` to obtain the current version, schools, permissions and candidate summary. Only participating coaches and staff can access this endpoint. Send that integer `version` with each subsequent action. Exact retries return the prior receipt. The database rejects conflicting versions.

- Coaches use `propose` with an offset timestamp in `tipoff`. The other coach uses `confirm`. At game time `start` freezes signed players, verified names and active suspensions.
- For `submit`, send `exports` as one to four unmodified JSON strings, ordered from quarter one. This batch interface expects a complete set including each prior segment. The service preserves the original text and verifies assignments against the snapshot. Corrections use a new set with a required private `reason`. An incomplete game or tie stays under review.
- Native files contain Home and Away username maps with the numeric fields below. Provide `timing: { quarterSeconds, segments }` with one positive quarter count per file. The provider omits timing and school names. Match each username uniquely on its assigned side at tipoff, then derive scores and run the same checks and fingerprints as the ID format. Both preview and submit require the same timing. Original files and timing are retained in the private audit trail.
- The existing ID-based format uses integer FirstQuarter, QuartersPlayed and QuarterSeconds plus Home and Away objects containing School (directory slug), Score and Players. Player rows require a string RobloxUserId and every numeric field in lib/results/box-score.ts. Overtime scoring belongs in the final segment.
- Independent staff use `review` for the queue, `history` for the audit trail and `reject` with a reason to request changed files. Suspension violations require a ruling. Use `previewCorrection` before `correct`. Staff use `verify` with an explicit boolean `mercy`. A large margin alone does not automatically end the game. A disputed result needs a documented reason. Use `dispute` to freeze a result and `correct` to replace the candidate before verifying it again.
- `forfeit` requires `winner` of home or away. `double-forfeit` is a distinct decision. Both require a reason. Suspended participation blocks ordinary verification and forfeits. Staff can `flag` a side on video evidence. In a mercy loss the other coach must `choose` replay or ffl. Staff record `replay` or `ffl` separately. A non-mercy FFL requires a documented material-impact finding and `materialImpact: true`. Both-side violations remain held.

## Integration limits

Review interrupted export semantics, cross-division regional weighting, both-side violations, and tie ordering with the league. No regional weights are inferred. The results APIs do not implement tournament progression, deadline extensions, or automated Discord messaging. Reconcile migration history with the hosted project before rollout. Run `node --test scripts/check-competition.mjs` on Node 22.18 or newer for isolated PostgreSQL tests.
