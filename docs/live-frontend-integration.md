# Live frontend integration

Coordinate local checks, endpoint availability and incoming changes in [issue #4](https://github.com/YoXeno/nhba-website/issues/4). Include the branch or PR, reproduction steps, expected behavior and affected files. Keep credentials, callback URLs containing codes, cookies and private account data out of reports.

## Current public data

On the Phase 2 base `fda3a3e`, the public directory is available through `GET /api/schools`. The homepage, directory, school detail and rankings views use the same reader in `app/schools/use-schools.ts`. The homepage makes one request for both the school count and showcase. It accepts the active directory's `schools` array with `id`, `name`, `slug`, `region`, `division`, `city` and `state`. City and state can be null. The reader normalizes division labels and uses the API's slugs for profile links.

The rankings page lists the active field alphabetically while official positions are unavailable. The school page displays directory data only. The schedule, statistics, awards and championships pages retain the league's published format and use pending states for unverified information. The existing public player route is `/players`. There is no individual public player route on the base revision.

No new dependencies, environment variables, API handlers, database changes or competition calculations are required by this PR.

## Public endpoints requested

These paths are proposals for the teams owning the data. The frontend makes no requests to missing routes. Please post the agreed paths, response examples, publication rules and PRs in issue #4.

| Proposed read | Consumers | Public fields needed |
| --- | --- | --- |
| `GET /api/games?view=upcoming&limit=3` | Homepage matchups | Published games in tipoff order with game ID, school names and slugs, round, region, division, status and ISO 8601 tipoff with offset. |
| `GET /api/games?view=results&limit=3` | Homepage results and schedule | Official results in newest-first order with game ID, round, home and away school names and slugs, both scores, explicit verification and completion time. |
| `GET /api/games?round=…&region=…&status=…` | Schedule and school profiles | Published round assignments including games awaiting dates. Support a school slug filter for profiles. |
| `GET /api/rankings?scope=national` | Homepage and rankings | Published ranking release, effective date, server-assigned positions, school slugs, names, records and ratings. Support region and division filters. |
| `GET /api/statistics` | Leaderboards | Published player or team category values, labels, units and ordering, filtered by region and division. |
| `GET /api/players` and `GET /api/players/{slug}` | Player directory and profiles | Approved public display names, player slugs, school references, region, division and public stats. Keep account identifiers and application data private. |
| `GET /api/schools/{slug}/roster` | School profiles | Published player slugs and display names, school names and slugs, optional public jersey numbers and positions. A school filter on the public players endpoint would also work. |
| `GET /api/awards` and `GET /api/championships` | Awards and postseason | Season, award recipients, selections, verified records, bracket rounds, seeds and published results. |

Return a successful empty collection for an available feed with no published entries. The UI should distinguish this from a failed request. The backend owns official ordering, ranking calculations, game status and eligibility.

## Phase 3 component handoff

The components in `app/league-data/` take public display models. The API teams can choose their own response envelopes. Confirm field mapping, filtering, ordering, pagination, cache policy and publication rules in issue #4 before connecting a reader. The directory remains the only live sports feed.

- `feed.tsx` defines `Feed<T>`. Use `unpublished` until the endpoint exists, `loading` during a request and `error` for a failed request or malformed response. A client reader can provide a retry callback. Use `ready` with an empty `items` array for a successful query with no matches. The `pending` prop preserves the existing unpublished view.
- `games.tsx` exports `Schedule` and `Scores`. Both need a game ID, round and two public schools. A school reference has a display name and a validated directory slug. Matchups need a status label and nullable tipoff. Map times to RFC 3339 with seconds and an explicit offset or Z. The UI displays UTC. Scores require a completion timestamp, two nonnegative integer scores and `verified: true` from an official source. A completed game alone does not establish verification.
- `tables.tsx` exports `Rankings` and `Statistics`. Pass the official release for the selected scope, keeping positions and ties in server order. Rankings show the school, position and nullable record and Elo rating. Each statistics row has a stable ID, name, nullable position and value, and display unit. Pass the category and player or team subject separately. Percentages must already be in display units.
- `players.tsx` exports `PlayerProfile`, `PlayerDirectory` and `SchoolRoster`. Allowlist only the public player slug, display name, optional school reference, position and jersey number. Normalize numbers to strings to preserve zero and leading zeros. A roster also takes the current school. The API must enforce publication and school membership before returning any rows.

`HomeLeague` accepts independent `upcoming`, `results` and `rankings` feeds. The schedule and statistics pages have controls for selecting a query. When adding readers, discard stale responses after a filter change. The rankings page currently offers an alphabetical directory while rankings are unpublished. Keep scope and division controls with the official release reader when data becomes available.

Run `node --test scripts/check-league-components.mjs` for isolated rendering checks. It uses the installed TypeScript compiler and writes only to the ignored Next.js cache. No server, credentials or external data are required.

## Film room

`app/film-room.tsx` has one optional feature each for `trailers`, `highlights` and `mixtapes`. Add approved media to the `published` map with a title, description and local public paths for the video, poster and English WebVTT captions. The native player uses inline playback, controls and no video preload. Empty categories render no video element or play button.

## Local verification

With the normal local configuration and dependencies in place, run `npm.cmd run build` and start the production server with `npm.cmd run start -- --hostname 127.0.0.1 --port 3129`. In a second terminal, run `node scripts/check-public-integration.mjs 3129`. The script uses loopback, sends no session cookies, follows no redirects and submits only empty JSON for rejection checks. It exits nonzero on an unexpected response.

- Compare each region and division combination with the directory response. Verify previous and next wrapping, keyboard activation, reset, lookup by name or location, profile navigation and an unknown slug.
- In a browser, block the directory request, confirm retry, then restore the live response. Check an empty list and malformed response separately.
- Verify the signed-out registration lock and coach and staff login redirects. Successful OAuth requires the original browser session on the configured callback origin. Privileged flows require authorized test accounts.
- Discord interactions run inside Next.js. The command registration script updates the external server and is unnecessary for a read-only check.
- Check keyboard focus, mobile menus, reduced motion, the results and film room anchors, and small screens down to 320 CSS pixels.
