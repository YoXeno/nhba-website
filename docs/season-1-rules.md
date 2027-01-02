# NHBA Season 1 approved league rules

Owner decisions approved in the [PR #18 implementation directive](https://github.com/YoXeno/nhba-website/pull/18#issuecomment-7861475427). These rules extend the existing 32-school field, four regions, two divisions, 14 regular-season rounds, K40 Elo, tier upset bonuses, mercy treatment and season carryover.

## Rankings and scheduling

National releases order by unrounded Elo, point differential, wins, points scored, fewest points allowed and persisted opening rank. Week zero preserves the opening order. Regional standings use regular-season weighted win percentage. Ordinary decisions carry a weight of one. A Division II win against Division I contributes 1.25 wins and a Division II loss contributes 0.75 losses. Divide weighted wins by the sum of weighted wins and losses, retaining raw records and using national position for equal regional percentages. Withhold affected weekly releases during disputes. Original release positions remain the historical Elo tier evidence, while corrected releases recalculate public ordering.

Every regular-season school plays its seven regional opponents home and away. Leadership initializes the season, including 19 weekly deadline slots for regular and postseason rounds. The initial deadline is the next available Sunday at 11 PM America/Chicago. Subsequent deadlines are weekly, observing Central daylight saving. Existing active seasons receive deadlines for remaining weeks. Coaches propose and confirm tipoff times within the applicable deadline. Staff with league operations authority may extend an unclosed week to a later timestamp with a documented reason. The deadline determines game scheduling, while manual publication requires every assigned game through the week to be resolved. No-show decisions require evidence of the missed agreed time or expired deadline. Assigned coaches can protest eligible results within 24 hours of recorded game completion. A valid protest withholds the result until independent leadership review. Transfer appeals remain unavailable.

## Postseason

The league manually closes week 14 before assigning playoffs. Within each region and division, regional seeds come from the final published regional division order. Higher seeds host #1 vs #4 and #2 vs #3. Both verified semifinal winners advance to the regional final and qualify for nationals once the regional finals are confirmed. Regional finals are week 16. Eight national qualifiers per division are ordered by final regular-season national rank. Fixed national quarterfinals are #1 vs #8, #4 vs #5, #2 vs #7 and #3 vs #6. The first two winners meet, as do the latter two; the winners meet for the national championship. Higher seeds host every national game. Leadership assigns rounds 15–19 only after official preceding results and manual closure. The database checks expected slots and exact matchup counts.

Double forfeits record two losses, zero points and −40 Elo per school. A playoff double forfeit holds advancement until independent leadership records an explicit adjudication and reason. That decision preserves the 0–0 official score. A disputed or corrected result that conflicts with downstream assignments holds advancement and publication for review. Leadership may explicitly repair pristine unstarted assignments with an audited reason. Played or otherwise acted-on games require a documented leadership investigation; the assignment process preserves those records. Archive requires closure through week 19, both division championships, valid brackets, the expiry of all 24-hour protest windows and resolution of outstanding game disputes and correction/incident cases.

## Eligibility and roster transactions

An ordinary forfeit gives suspension-service credit only to the non-offending winning side's suspended players on the frozen eligible roster. Verified played games retain existing credit. Double forfeits, suspended-player FFLs and replays receive no additional credit. A result withdrawal removes its credit. Both teams using suspended players requires investigation and defaults to replay. Non-mercy FFL requires a material-impact finding supported by statistics and footage. Mercy-choice protections, K40 and the approved FFL mercy calculation are preserved. No suspension resets automatically.

All recruitment, release and registration actions still respect the explicit league, division and school controls. After the regular season, an eliminated school may grant releases only if controls permit. Recruitment remains blocked during that division's postseason run. A division with a finalized championship and consistent bracket may use manually enabled controls. The other division can remain locked. The final regular-season deadline and closure block transfers into postseason runs.

The existing application and offer-acceptance transaction now handles transfers atomically. One active signing remains mandatory, and one transfer per season is allowed unless leadership documents an additional-transfer exception. Acceptance releases the previous signing, creates the new signing and records the transaction. Same-division transfers without coach release incur the approved three-game suspension; cross-division transfers and released players bypass only that transfer-specific suspension. Existing disciplinary restrictions remain in effect. The durable role-sync job confirms the new mapping and removes the previous school role when safe; conflicting Head Coach assignments require staff review.

## Staff authority and competitive integrity

| Role | Scope |
| --- | --- |
| Founder / Overseer | Critical controls, final disputed rulings, sanctions, competition assignment and closure, audit decisions and exceptions. |
| Administrator | Applications, routine independent results review/approval, documented deadline extensions and award selection. |
| Moderator | Player moderation and private integrity investigation reports. |
| Trial Moderator | Limited moderation reports and own report history. |
| Referee | Game incident and evidence reports. |
| Statistician | Box-score review, correction requests and verified award selection. |
| Ticket Support | Private support reports and resolution. |
| Head Coach | Assigned-school roster and game operations, coach game protests. |
| Athletic Director | Coaching category only; no implicit head or staff privileges. |

Role scopes use current linked Discord membership and database capability checks. Independent approval excludes school conflicts and frozen roster participation. Only leadership may issue final sanctions or temporary eligibility restrictions. Case access is limited by role and reporter, and evidence, rulings, restrictions, lifts and sanctions are recorded in the audit trail. Existing verified account-link mismatches or duplicate account attempts create a deduplicated private review alert. Account age and matches never automatically sanction a player. A restriction requires a documented leadership decision, a future expiry and a linked case. The frozen tipoff roster records eligibility restriction state; recruitment and transfer acceptance also check active restrictions. Collection is limited to existing identity-link signals and staff-submitted evidence. Advanced device, network, GPU and VPN data remain outside this implementation.

## Statistics and recognition

Player totals and per-game averages appear after the first verified appearance in the selected season and stage. Career totals include regular season and postseason. A verified nonzero box-score stat establishes an appearance. All-zero lines count only when independent staff explicitly confirm participation with supporting evidence during verification. Averages and shooting percentages show games played. FG%, 3P% and FT% each show attempts and rank players from their first attempt in that category. Zero attempts display as unranked N/A. Individual regular-season awards require seven of the 14 scheduled games. Weekly honors require a verified appearance in the closed regular-season week.

Staff select Player of the Week, MVP, DPOY, FOY, 6MOY, MIP and the three All-NHBA teams using verified regular-season statistics. All-NHBA slots one and two are guards, three and four forwards, and five center. A player can appear on only one All-NHBA team per season. Corrections that remove eligibility withhold the associated honor. Public record-book entries derive from approved game lines, including separate stage filters and all-season career scoring.

## Staging and release

Apply the seven new migrations in timestamp order after game review and season membership. The production ledger requires reconciliation before any authorized rollout. Current competition milestones and critical controls remain manual. The isolated staging migration verification uses rolled-back fixtures; local regression coverage includes a complete 224-game season, all 38 postseason games, division-weighted standings, playoff correction holds, deadline/DST checks, role restrictions, transfers, suspension service and awards.

For interrupted games, resume from the remaining game clock, using the nearest supported 30-second interval. Combine only independent stat sheets. Reject a repeated sheet when every mapped player’s numeric statistics are identical, regardless of filename or key order. If at least one player’s numbers differ, accept the distinct sheet for combined preview and staff review; roster changes are review signals, not automatic disqualification. Wrong-school or unrecognized players are rejected. A multi-sheet submission enters the staff queue and generates a private staff alert; official stats and Elo still require independent approval. A real interrupted export and live authenticated rehearsal remain verification items, not unfinished rules. Production migration, deployment and reopening controls require separate approval.
