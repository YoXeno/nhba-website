# Competition and results handoff

These migrations are for review only. They are independent of the recruitment migration. Do not replay older migrations against the hosted project. The service role executes these RPCs. Browser roles have no direct access. All writes require a same-origin session and JSON.

## Season and publication

Staff POST to `/api/competition` with `action: "initialize"` and a positive integer `season`. Initialization validates the field and persists the opening release, then schedules 224 regular games without dates. Repeating initialization leaves those rows intact. A future season requires an archived predecessor and a full returning field. Staff close a completed week with `action: "close"`, `season` and `week`. There is no automatic closure.

`GET /api/rankings?scope=national` returns `release` (season, week and publishedAt) and ordered `items` (school name and slug, position, record, rating). A missing release yields null and an empty array. Initial releases use week zero. Equal ratings use the persisted opening position for deterministic display. Only closed weeks are published. A disputed week and later releases are withheld. Corrections rebuild the public values while preserving the actual opening tiers for SOS. Internal Elo remains unrounded. Staff should review the equal-rating convention before the first release.

## Result actions

POST to `/api/results` with a game UUID in `game` and `action: "context"` to obtain the current version, schools, permissions and candidate summary. Only participating coaches and staff can access this endpoint. Send that integer `version` with each subsequent action. Exact retries return the prior receipt. The database rejects conflicting versions.

- Coaches use `propose` with an offset timestamp in `tipoff`. The other coach uses `confirm`. At game time `start` freezes signed players, verified names and active suspensions.
- For `submit`, send `exports` as one to four unmodified JSON strings, ordered from quarter one. This batch interface expects a complete set including each prior segment. The service preserves the original text and verifies assignments against the snapshot. Corrections use a new set with a required private `reason`. An incomplete game or tie stays under review.
- Each segment uses integer FirstQuarter, QuartersPlayed and QuarterSeconds plus Home and Away objects containing School (directory slug), Score and Players. Player rows require a string RobloxUserId and every numeric field in lib/results/box-score.ts. Overtime scoring belongs in the final segment. This is the NHBA import contract pending a real, anonymized Practical Basketball sample.
- Independent staff use `verify` with an explicit boolean `mercy`. A large margin alone does not automatically end the game. A disputed result needs a documented reason. Use `dispute` to freeze a result and `correct` to replace the candidate before verifying it again.
- `forfeit` requires `winner` of home or away. `double-forfeit` is a distinct decision. Both require a reason. Suspended participation blocks ordinary verification and forfeits. Staff can `flag` a side on video evidence. In a mercy loss the other coach must `choose` replay or ffl. Staff record `replay` or `ffl` separately. A non-mercy FFL requires a documented material-impact finding and `materialImpact: true`. Both-side violations remain held.

## Integration limits

Review actual export mapping, cross-division regional weighting, both-side violations, and tie ordering with the league. No regional weights are inferred. The results APIs do not implement tournament progression, deadline extensions, automated Discord messaging, or a staff upload UI. Reconcile migration history with the hosted project before rollout. Run `node --test scripts/check-competition.mjs` on Node 22.18 or newer for isolated PostgreSQL tests.
