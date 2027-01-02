# Private support tickets

Player-facing route: `/support` (footer and player portal). A Discord-linked account can ask for help before Roblox verification. It can open, read and reply to **its own** tickets, and check whether they are open or closed. No real name, age, contact information, IP address or password is requested. Categories are account, recruitment, competition, website/bot and other.

Founder, Overseer and Tickets Support use the existing staff portal's **Support tickets** queue. The case's original report and shared conversation are separate from the internal decision note. Support staff should send a requester-visible reply before closing with an internal resolution note. Older internal support cases have no shared thread and are not exposed to requesters. Staff permissions for other report types and sanctions remain unchanged.

The service-role-only RPC validates linked identity and ownership, rechecks live Discord support permissions via the existing server session, and ignores client-supplied role/identity assertions. RLS is enabled with no direct anon/authenticated grants. Requests reject cross-origin posts and large input. Shared messages contain a role label (requester or NHBA support), not staff account identifiers. The staff view shows linked usernames only. Resubmits with the same request ID and payload are idempotent.

To limit abuse: at most 3 open and 5 new tickets per account in 24 hours; 5 replies per minute per account; 30 requester replies per day; 200 total replies per ticket. List shows up to 100 recent tickets with open ones first. These limits are initial operational defaults, adjustable after launch. No attachments or Discord notifications are included in this first release. Existing privacy requests still go directly to bh_xeno, not the general support queue.

## Release

Apply `20270102063025_player_support_tickets.sql` before deploying the route. It adds two private tables, indexes and a service-only invoker RPC; existing cases, league controls, school mappings, competition data and legal contact process are preserved. The privacy page adds a factual support-ticket disclosure; update the policy's effective-date notice and communicate the change when publishing.

The migration and permissions are covered by `scripts/check-support.mjs`; HTTP authorization by `scripts/check-role-routes.mjs`; upgrade by `scripts/check-release-upgrade.mjs`. Use isolated fixtures, never create real support tickets on production just to test. Before rollout, verify the hosted preview with authorized linked accounts and actual Tickets Support or leadership roles if available.
