# NHBA registration release review

## Launch readiness checklist, December 17, 2026

[PR #14](https://github.com/YoXeno/nhba-website/pull/14) established the coach roster controls at `12f2e9a`. Registration was open during the earlier review. Leadership approved a temporary closure pending Legal Center publication. [PR #15](https://github.com/YoXeno/nhba-website/pull/15) subsequently published the approved policies at `3da06ea`.

- [x] **League controls.** Supabase shows registration, recruitment and releases closed, with no enabled overrides. The closure has one audit entry. The public registration API returned `open=false` and the page showed both application paths closed.
- [x] **Navigation and mobile.** All 17 distinct header, footer and homepage anchor targets passed. Home, Schools, Register and Coach Login had no horizontal overflow at 320 and 390 pixels. The mobile menu opened and navigated to Schools and Register without browser errors.
- [x] **School assignments.** All 32 active schools have distinct mappings. The designated Atascocita coach passed the linked identity, role and assignment checks.
- [ ] **Live coach session.** The production check stopped at Discord sign-in. After the designated coach signs in, verify the private roster shows only Atascocita and no offer or release buttons. Do not submit transactions.
- [ ] **Discord delivery.** The read-only check found no Gateway listener in the website repository. Discord reported zero session starts used in the current allowance. An existing external listener could still be running. Confirm with the bot operator before [switching interaction delivery](https://docs.discord.com/developers/interactions/receiving-and-responding). The HTTP endpoint remains unset, `/sign` is registered and `/syncschools` is absent. No commands were activated.
- [x] **Legal Center publication.** The December 17 release published the Terms and Privacy Policy. See [publication and operational follow-up](legal-publication.md) for the agreed contact, deletion process, age and guardian requirements, and outstanding retention details.
- [ ] **Registration reopening.** Keep registration closed until leadership explicitly reopens it.

## Earlier production verification before PR #14

Vercel deployed PR #13 at `d6f1528`. Supabase project `yhpiyasyhmrkkrzizzsc` recorded the four files below as one migration, `20261217083728_results_intake_recruitment_official_k40_discord_authorization`. **Do not replay those files on production.**

- The release plan called for closed controls. At verification, both `/api/registration` and the database showed registration **open**. Recruitment and releases were closed. Terms and Privacy still showed pending approval. Leadership should confirm the registration setting and resolve the remaining policy decisions.
- All 32 active schools had distinct mappings. The sync audit entry was present. The new server signature was executable by the service role. Browser access and the legacy server signature were disabled.
- The designated Atascocita account matched its Discord provider and had a verified Roblox link. The live Discord scan found one mapped school, the Head Coach role and no conflict. The database coach check allowed Atascocita and rejected the other 31 school role IDs. The public roster listed a coach. An authenticated browser check of the private roster is still pending.
- Discord had a guild `/sign` command. The HTTP interactions URL was unset and `/syncschools` was absent. The Staff dashboard can sync school mappings independently.

The checks were read-only. Recheck the live controls before relying on this snapshot.

## Findings before rollout

- Supabase returned HTTP 200 for the directory with 32 active schools. Eight coaching application requests returned 404. The existing dashboard dropped the whole response and displayed its initial empty counters. A direct read returned `PGRST205` for `coach_applications`.
- Five HTTP 404 responses for `/rest/v1/rpc/save_school_roles` explain the generic sync error. The function was missing. Role matching succeeded before persistence. No Discord permissions need to change.
- Vercel reported a prerender time read during session loading on the Staff and Coach login routes. These pages now wait for an incoming request before checking the session.
- All four linked identities matched their Discord providers and had verified Roblox links and the configured Eligible role. Three held a leadership role and none held Head Coach. This aggregate check does not establish a successful browser login.
- The bot policy URLs already point to the production Legal Center. The bot has a guild `/sign` registration. The HTTP interactions endpoint was unset and `/syncschools` was absent. The website's Staff sync action uses the same server checks and can operate independently.

## Applied migration sequence

The ledger contains `20261217012331_registration_safety`. That change is the existing local `20261217010812_registration_safety.sql`. The earlier foundation tables and schools already exist despite the incomplete ledger. **Do not replay these files, reseed schools, or run an unfiltered database push.** The local upgrade test uses these four files in `supabase/migrations` in order.

| Order | File | Dependency and effect |
| --- | --- | --- |
| 1 | `20261217010402_results_intake.sql` | Uses existing schools and identity tables. Adds persistent player slugs, result storage and suspension support. |
| 2 | `20261217011058_recruitment.sql` | Uses existing registration controls and audit. Adds coach applications, offers, role jobs, interaction deduplication and school mapping functions. |
| 3 | `20261217012148_official_k40.sql` | Requires results intake. Adds rating history, K40 calculations and publication functions. Does not initialize a season. |
| 4 | `20261217015641_discord_authorization.sql` | Requires all previous objects. Retires legacy grants, preserves past coaching records, and adds current Discord authorization and complete mapping validation. |

The local upgrade test applies these four files in a single transaction to a populated pre-release fixture. Prefer a single atomic release with recorded migration history. Stop on any schema mismatch. Keep legacy privileged routes out of service while replacing signatures. Do not leave only the earlier legacy RPCs deployed. If deployment fails after cutover, keep controls closed and fix forward. Do not restore broad grants or remove records to recover access.

## Original rollout checklist

1. Confirm the intended PR commit is serving production and `/api/registration` returns HTTP 200 and `open=false`. Confirm the old unauthenticated and manual signing paths are denied.
2. Sign in as an actual linked Founder or Overseer. Verify the Staff dashboard loads all 32 active schools. Use **Match Discord school roles**. The server validates the full set, saves atomically, and reads every ID back. Confirm the audit event and the counts below. This operation must never grant a Discord role or submit an offer.
3. Verify a real appointed head using the linked Discord account, the Head Coach role and exactly one mapped school. Check the coach portal and own-school roster. Test denials with an unprivileged account. Do not assign test roles or manufacture signings on production.
4. Verify the Discord and Roblox redirects, account status, and verified-role state with an authorized participant. Use synthetic local fixtures for registration and approval writes. Do not use live player notifications as a test.
5. If Discord command activation is approved, configure the existing application's production interactions URL and register the two reviewed guild commands. Check signed requests without issuing real offers. Avoid disrupting an existing gateway integration.
6. Approve the operator, private request channel, verification and deletion workflow, retention and backups, minimum age and guardian policy, and effective date. Finalize the Terms and Privacy Policy before accepting applications. Leadership must explicitly open registration separately.

### Read-only postflight

```sql
select count(*) filter (where is_active) as active,
       count(discord_role_id) filter (where is_active) as mapped,
       count(distinct discord_role_id) filter (where is_active) as distinct_roles
from public.schools;

select operation, enabled from public.league_controls where scope='league';
select count(*) as syncs from public.league_audit where action='syncschools';
select has_function_privilege('service_role',
  'public.save_school_roles(jsonb,text,jsonb,text,text)','execute') as server_sync,
  has_function_privilege('authenticated',
  'public.save_school_roles(jsonb,text,jsonb,text,text)','execute') as browser_sync,
  has_function_privilege('service_role',
  'public.save_school_roles(text,jsonb,text,text)','execute') as legacy_sync;
```

The original rollout target was 32 active, mapped and distinct roles, all controls closed, at least one sync audit entry, and only the new server signature executable. Compare current controls with the latest leadership decision.

## Local verification

```powershell
node --test scripts/check-account-link.mjs scripts/check-competition.mjs scripts/check-discord-access.mjs scripts/check-league-components.mjs scripts/check-recruitment.mjs scripts/check-registration.mjs scripts/check-release-upgrade.mjs scripts/check-role-routes.mjs
npm.cmd run lint
npm.cmd run build
.\node_modules\.bin\tsc.cmd --noEmit
```

Run `node scripts/check-public-integration.mjs 3193` against a local production server on port 3193. The signed-out checks perform no application or roster writes.
