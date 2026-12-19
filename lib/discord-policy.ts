// Approved NHBA identifiers from coordination issue #4. Names never grant access.
export const guildId = "1565815822738526390";
export const roles = {
  leadership: { founder: "1581106143118233671", overseer: "1565815822797242553" },
  staff: {
    administrator: "1581106144179523594", moderator: "1581106149711941782",
    trialModerator: "1581106150848466984", support: "1581106151674744854",
    referee: "1581106161921556480", statistician: "1581106210990587945",
  },
  coaching: { head: "1581106157987303557", athleticDirector: "1565815822797242555" },
  eligible: "1565815822738526397",
  other: ["1565815822797242554", "1581106161921556480",
    "1581106163259412521", "1581106210990587945", "1581106212957720626",
    "1581106155529306122", "1581106160985972736"],
  bots: ["1579630264697495678", "1581105830944579585", "1581784638739710045", "1581106132309643274"],
};
export const reservedIds = new Set([guildId, roles.eligible, ...Object.values(roles.leadership), ...Object.values(roles.staff),
  ...Object.values(roles.coaching), ...roles.other, ...roles.bots]);

export function permissions(ids: string[]) {
  const isLeadership = Object.values(roles.leadership).some(id => ids.includes(id));
  return { isLeadership, isStaff: isLeadership || Object.values(roles.staff).some(id=>ids.includes(id)), isAthleticDirector: ids.includes(roles.coaching.athleticDirector) };
}

const grants = {
  administration:[roles.staff.administrator],routine_results:[roles.staff.administrator],operations:[roles.staff.administrator],
  review_stats:[roles.staff.administrator,roles.staff.statistician],incident:[roles.staff.administrator,roles.staff.referee],
  moderation:[roles.staff.moderator],moderation_report:[roles.staff.moderator,roles.staff.trialModerator],
  support:[roles.staff.support],awards:[roles.staff.administrator,roles.staff.statistician],
};
export type Capability = keyof typeof grants;
export function hasCapability(access:{isLeadership:boolean;roleIds:string[]},capability:Capability) {
  return access.isLeadership || grants[capability].some(id=>access.roleIds.includes(id));
}

export type School = { name: string; is_active: boolean; discord_role_id: string | null };
export type Head = { id: string; roles: string[] };

export function resolveHeads(schools: School[], heads: Head[]) {
  const mappings = new Map<string, School>();
  const issues: string[] = [];
  const conflicts = new Map<string, string>();
  const assignments = new Map<string, { school: string; role: string }>();
  const holders = new Map<string, string[]>();
  for (const school of schools) {
    const id = school.discord_role_id;
    if (!id) {
      if (school.is_active) issues.push(school.name + " has no mapped Discord role.");
      continue;
    }
    if (typeof id !== "string" || !/^\d{15,22}$/.test(id) || mappings.has(id) ||
        reservedIds.has(id) || id === process.env.DISCORD_VERIFIED_ROLE_ID) {
      throw new Error("Invalid or duplicate school role mapping.");
    }
    mappings.set(id, school);
  }
  function flag(id: string, message: string) {
    issues.push("Head Coach " + id + " · " + message);
    conflicts.set(id, message);
    assignments.delete(id);
  }
  for (const head of heads) {
    const matches = head.roles.filter(id => mappings.has(id));
    // A multi-school member also conflicts with every other head at those schools.
    for (const id of matches) holders.set(id, [...(holders.get(id) ?? []), head.id]);
    if (matches.length !== 1) {
      flag(head.id, matches.length ? "Multiple school roles detected." : "No mapped school role found.");
      continue;
    }
    const school = mappings.get(matches[0])!;
    if (!school.is_active) flag(head.id, "School is inactive.");
    else assignments.set(head.id, { school: school.name, role: matches[0] });
  }
  for (const [role, ids] of holders) {
    if (ids.length > 1) for (const id of ids) flag(id, "Multiple head coaches for " + mappings.get(role)!.name + ".");
  }
  return { assignments, conflicts, issues, mappings };
}
