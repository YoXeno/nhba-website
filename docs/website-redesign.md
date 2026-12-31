# NHBA website redesign

## Current site

The shared header links to the schedule, rankings, schools, players and statistics. More opens the league center, results, championships, awards and film room. Portals opens player, coach and staff access. On phones, Menu contains both groups.

The site uses the supplied `public/nhba-logo.png` for the header, watermark and site icons. Anton and Geist are served locally through Next.js from the locked Fontsource dependencies. Use `npm ci` when setting up a fresh checkout.

The league center reads the public schedule, results and rankings feeds. School spotlight uses the active school directory. Empty, loading and error states are distinct. Videos remain unpublished until approved material is added to `app/film-room.tsx`.

### Portal navigation

The shared navigation in `app/portal-shell.tsx` uses URL fragments. Switching sections preserves the current draft while the portal stays mounted. Each portal supplies only the sections available to the current role. Server permissions still govern every operation.

| Portal | Starting view | Example links |
| --- | --- | --- |
| Player | Verification, school and signing offers | `/portal#offers`, `/portal#statistics`, `/portal#coaching` |
| Coach | Team roster and upcoming matchup | `/coach#recruitment`, `/coach#upcoming`, `/coach#eligibility` |
| Staff | League overview and review queues | `/staff#game-reports`, `/staff#season`, `/staff#league-rule-operations` |

The player portal reads the signed-in user's own player profile ID under the existing row-level security policy. Season statistics come from verified box scores. Players can check private restrictions with the existing Discord `/eligibility` command.

### Review before merging

- Run `npm run check` and `npm run test:integration:local`. The local suite builds with its own test environment. Run `npm run build` again for a preview with the configured public feeds.
- At desktop and phone widths, use the keyboard to open and dismiss menus, follow a filtered school to its roster, and change the schedule round and rankings region.
- With test accounts, check that each role sees its own permitted sections, Back restores the previous section, and Escape cancels a confirmation. Check both open and closed registration. Exercise writes in an isolated test league.

## Historical Phase 1 handoff

This document records the original Phase 1 handoff. The coach and staff links
were separated before merge. See [Live frontend integration](live-frontend-integration.md)
for the current public data sources and verification steps.

The integration branch `codex/website-redesign` includes the original redesign
commit `5f3e964` from [PR #2](https://github.com/YoXeno/nhba-website/pull/2).
Both PRs contain the same frontend changes. Use the integration PR for review
and avoid applying the redesign twice.

## Files and behavior

| File | What changed |
| --- | --- |
| `app/page.tsx` | Rebuilds the homepage around a court hero, league center, school showcase, film room, registration and portal links. |
| `public/nhba-court-hero.png` | Supplies the static court artwork displayed with Next.js Image. |
| `app/home-showcase.tsx` | Adds a school carousel with four region filters, Division I and II filters, loading, retry and empty states. Each school links to its directory page. |
| `app/layout.tsx` | Updates site metadata and the shared page layout, including the skip link, header and footer. |
| `app/site-header.tsx` | Groups league, competition and portal links. One desktop dropdown opens at a time. Clicking outside closes it, and Escape returns focus to its trigger. Mobile uses a collapsible menu. |
| `app/globals.css` | Adds responsive layouts, the mobile league card rail, dropdown transitions, focus styles and reduced motion support. |
| `docs/website-redesign.md` | Records the integration details for this change. |

## Dependencies and data

No new packages, environment variables, migrations or service configuration
are required. The redesign uses the existing Next.js, React and Tailwind CSS
setup. Authentication, API handlers and database schemas are unchanged.

The school showcase reads the existing `GET /api/schools` response. It expects
a `schools` array with `id`, `name`, `slug`, `city`, `state`, `region` and
`division`. City and state may be null. Region and division must be strings.
The filters recognize South, Midwest, Northeast and West, and divisions I
and II with or without the word “Division”. School links use `/schools/[slug]`.

Matchups, results, rankings, trailers, highlights and mixtapes show static
pending states. Publishing data in the backend alone will not populate those
homepage sections. The schedule and rankings links open the existing pages.

## Integration checks

- Review the shared layout and global link, button and focus styles alongside
  changes to other routes. The header and footer link separately to `/portal`,
  `/coach/login` and `/staff/login`. The homepage's combined “Staff & coach
  portals” link currently opens only `/staff/login`.
- In an environment with school data, check region and division filtering,
  previous and next controls, and school detail links. Local verification
  reached the retry state after the schools API returned HTTP 500.
