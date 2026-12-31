"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PortalSection, useConfirmation, usePortal } from "@/app/portal-shell";
import DiscordChannelSettings from "./discord-channel-settings";

type School = {
  id: string;
  name: string;
  city: string;
  state: string;
  region: string;
  division: string;
  is_active: boolean;
  discord_role_id: string | null;
};

type Application = {
  id: string;
  roblox_username: string;
  discord_user_id: string | null;
  school: string;
  grade: string;
  position: string;
  jersey_number: number | null;
  introduction: string;
  status: string;
  created_at: string;
};

type Signing = {
  id: string;
  username: string | null;
  school: string;
  status: string;
  signed_at: string;
};

type Coach = {
  discord_user_id: string;
  school: string;
  is_head_coach: boolean;
};

type Identity = {
  discord_user_id: string;
  discord_username: string;
  discordCreated: string | null;
  linked: string | null;
  verified: string | null;
  roblox_username: string | null;
};

type DashboardData = {
  unavailable?: string[];
  warnings?: string[];
  isLeadership: boolean;
  coachIssues: string[];
  candidates: { applicant: string; school: string; head?: boolean }[];
  controls: { operation: string; scope: string; enabled: boolean }[];
  schools: School[];
  applications: Application[];
  signings: Signing[];
  coaches: Coach[];
  identities: Identity[];
};

const datasets = ["applications", "signings", "candidates", "coaches", "controls", "identities"] as const;

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function isDashboard(value: unknown): value is DashboardData {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<DashboardData>;
  return typeof result.isLeadership === "boolean"
    && isStringList(result.coachIssues)
    && Array.isArray(result.schools)
    && datasets.every(key => Array.isArray(result[key]))
    && (result.unavailable === undefined || isStringList(result.unavailable))
    && (result.warnings === undefined || isStringList(result.warnings));
}

// Only the staff API's public error field is intended for display.
function staffError(status: number, error: unknown) {
  if (status === 401) return "Your session expired. Sign in again with Discord.";
  if (status === 403 && (!error || error === "Unauthorized")) {
    return "Staff access could not be confirmed. Check your Discord roles and try again.";
  }
  if (typeof error === "string" && error.trim()) return error;
  return "Staff data is unavailable. Try again in a moment.";
}

const regions = ["South", "West", "Midwest", "Northeast"];
const divisions = ["I", "II"];

function AccountHistory({ identity }: { identity?: Identity }) {
  if (!identity) return <p>Connection history unavailable.</p>;
  return (
    <p className="text-sm text-slate-300">
      Discord account created {identity.discordCreated ?? "unknown"} · Roblox linked {identity.linked ?? "unknown"} · Last verified {identity.verified ?? "unknown"}
    </p>
  );
}

export default function StaffDashboard() {
  const { active } = usePortal();
  const confirm = useConfirmation();
  const [data, setData] = useState<DashboardData | null>(null);
  const [scope, setScope] = useState("league");
  const [signingSearch, setSigningSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [schoolSearch, setSchoolSearch] = useState("");
  const [applicationFilter, setApplicationFilter] = useState("pending");

  const request = useRef<AbortController | null>(null);
  const loadData = useCallback(() => {
    request.current?.abort();
    request.current = new AbortController();
    const { signal } = request.current;
    return fetch("/api/staff/management", { cache: "no-store", signal })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (signal.aborted) return;
        if (!response.ok || !isDashboard(result)) {
          setData(null);
          setMessage(staffError(response.status, result?.error));
          return;
        }
        setData(result);
      })
      .catch(() => {
        if (!signal.aborted) {
          setData(null);
          setMessage("Unable to reach the staff service. Check your connection and try again.");
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    function recheckAccess() {
      setLoading(true);
      setMessage("");
      void loadData();
    }
    void loadData();
    window.addEventListener("focus", recheckAccess);
    return () => {
      request.current?.abort();
      window.removeEventListener("focus", recheckAccess);
    };
  }, [loadData]);

  function refreshData(message = "") {
    setMessage(message);
    setLoading(true);
    return loadData();
  }

  async function performAction(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/staff/management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || !result) {
        if ([401, 403].includes(response.status) || !result) {
          request.current?.abort();
          setData(null);
          setLoading(false);
        }
        setMessage(staffError(response.status, result?.error));
        return;
      }

      await refreshData(result.message ?? "Changes saved successfully.");
    } catch {
      request.current?.abort();
      setData(null);
      setLoading(false);
      setMessage("Could not confirm the change. Refresh the dashboard before trying again.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction(message: string, label: string, payload: Record<string, unknown>) {
    if (!busy && !loading && await confirm(message, label)) await performAction(payload);
  }

  const managed = ["overview", "schools", "applications", "coaches", "rosters", "channels", "roles", "controls"].includes(active);
  if (!data) {
    if (!managed) return null;
    return loading ? (
      <p role="status" className="py-8 text-slate-300">Checking staff access…</p>
    ) : (
      <div className="portal-panel space-y-4">
        <p role="alert">{message}</p>
        <button className="button button-primary" onClick={() => refreshData()}>Try again</button>
      </div>
    );
  }

  const unavailable = new Set(data.unavailable);
  const controlsAvailable = !unavailable.has("controls");
  const leagueSetting = (operation: string) => controlsAvailable
    ? data.controls.find(c => c.operation === operation && c.scope === "league")?.enabled
    : undefined;
  const registrationOpen = leagueSetting("registration");
  const candidates = unavailable.has("candidates") ? null : data.candidates.filter(candidate => candidate.head !== false);
  const pendingCount = unavailable.has("applications") ? null : data.applications.filter(a => a.status === "pending").length;
  const activeSignings = unavailable.has("signings") ? null : data.signings.filter(s => s.status === "active");
  const coaches = unavailable.has("coaches") ? null : data.coaches;
  const activeSchools = data.schools.filter(s => s.is_active);
  const fieldComplete = activeSchools.length === 32 && regions.every(region => divisions.every(division =>
    activeSchools.filter(s => s.region === region && s.division === division).length === 4));
  const mapped = activeSchools.filter(s => s.discord_role_id && /^\d{15,22}$/.test(s.discord_role_id));
  const uniqueMappings = new Set(mapped.map(s => s.discord_role_id)).size;
  const activeNames = new Set(activeSchools.map(s => s.name));
  const headSchools = new Set(coaches?.filter(c => c.is_head_coach && activeNames.has(c.school)).map(c => c.school));
  const filteredSchools = data.schools.filter(school =>
    [school.name, school.city, school.state].join(" ").toLowerCase().includes(schoolSearch.trim().toLowerCase()));
  const filteredApplications = unavailable.has("applications") ? null : data.applications.filter(a => a.status === applicationFilter);
  const filteredSignings = activeSignings?.filter(signing =>
    [signing.username, signing.school].join(" ").toLowerCase().includes(signingSearch.trim().toLowerCase()));
  const identityFor = (discordId: string | null) => unavailable.has("identities")
    ? undefined : data.identities.find(i => i.discord_user_id === discordId);
  const identityName = (discordId: string) => {
    const identity = identityFor(discordId);
    return identity?.roblox_username ?? identity?.discord_username ?? "Linked username unavailable";
  };
  const disabled = busy || loading;

  return (
    <>
      {managed && (message || loading || busy) && (
        <div role="status" className="sticky top-20 z-10 mb-4 flex items-center justify-between gap-3 rounded-md bg-slate-800 p-4 text-sm text-white">
          {busy ? "Saving changes…" : loading ? "Refreshing league data…" : message}
          {!busy && !loading && <button className="underline" onClick={() => setMessage("")}>Dismiss</button>}
        </div>
      )}
      <div hidden={loading || !managed}>
        {(unavailable.size > 0 || !!data.warnings?.length) && (
          <aside role="alert" className="mb-4 space-y-2 text-sm text-amber-200">
            <p>Some staff data could not be loaded. {Array.from(unavailable).join(", ")}</p>
            {data.warnings?.map((warning, i) => <p key={i}>{warning}</p>)}
            <button className="button button-outline" disabled={disabled} onClick={() => refreshData()}>Try again</button>
          </aside>
        )}
        {!!data.coachIssues.length && ["overview", "coaches", "schools", "roles"].includes(active) && (
          <details className="mb-4 text-sm text-amber-200">
            <summary className="cursor-pointer py-2 font-semibold">Coaching assignments need review ({data.coachIssues.length})</summary>
            <ul className="list-disc space-y-1 pl-5">{data.coachIssues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>
          </details>
        )}
        {["channels", "roles", "controls"].includes(active) && !data.isLeadership && (
          <p role="alert">Leadership access could not be confirmed. Reload this page to check your role.</p>
        )}

      <PortalSection id="overview">
        <div className="portal-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">League overview</h2>
            <button className="button button-outline" disabled={disabled} onClick={() => refreshData()}>Refresh data</button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[
              { label: "Active schools", value: activeSchools.length, id: "schools" },
              { label: "Head coaches", value: coaches?.length, id: "coaches" },
              { label: "Active signings", value: activeSignings?.length, id: "rosters" },
              { label: "Pending applications", value: pendingCount, id: "applications" },
            ].map(({label, value, id}) => (
              <a href={"#" + id} key={id} className="group py-2">
                <span className="block text-sm text-slate-300 group-hover:underline">{label}</span>
                {value == null
                  ? <span className="text-sm text-amber-200">Unavailable</span>
                  : <strong className="text-3xl tabular-nums">{value}</strong>}
              </a>
            ))}
          </div>
          <h3 className="mt-6 mb-2 text-lg font-bold">Review work</h3>
          <div className="portal-list">
            <a className="portal-row hover:underline" href="#applications">
              Player applications <span className="status">{pendingCount == null ? "Unavailable" : pendingCount + " pending"}</span>
            </a>
            <a className="portal-row hover:underline" href="#coaches">
              Head coach requests <span className="status">{candidates ? candidates.length + " pending" : "Unavailable"}</span>
            </a>
            <a className="portal-row hover:underline" href="#game-reports">Game reports <span aria-hidden="true">→</span></a>
            <a className="portal-row hover:underline" href="#league-rule-operations">Private review queue <span aria-hidden="true">→</span></a>
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer py-3 font-bold">Season readiness</summary>
            <dl className="portal-list text-sm">
              <div className="portal-row"><dt>Competition field</dt><dd>{fieldComplete ? "32 schools · Field complete" : "School distribution needs review"}</dd></div>
              <div className="portal-row"><dt>Distinct Discord school roles</dt><dd>{uniqueMappings} / {activeSchools.length}</dd></div>
              <div className="portal-row"><dt>Schools with a head coach</dt><dd>{coaches ? headSchools.size + " / " + activeSchools.length : "Unavailable"}</dd></div>
              {["registration", "recruitment", "release"].map(operation => {
                const enabled = leagueSetting(operation);
                return (
                  <div className="portal-row" key={operation}>
                    <dt className="capitalize">{operation}</dt>
                    <dd>{enabled == null ? "Unavailable" : enabled ? "Open league-wide" : "Closed"}</dd>
                  </div>
                );
              })}
            </dl>
            <p className="my-3 text-sm text-slate-300">Division and school restrictions may apply. Only Founders and Overseers can change league controls.</p>
            <a className="button button-outline" href="#season">Review competition progress</a>
          </details>
        </div>
      </PortalSection>

      <PortalSection id="schools">
        <div className="portal-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">School directory</h2>
            <label className="portal-field max-w-full">
              <span className="sr-only">Search by school, city or state</span>
              <input type="search" placeholder="School, city or state" value={schoolSearch} onChange={e => setSchoolSearch(e.target.value)} />
            </label>
          </div>
          {data.isLeadership && <p className="mt-2 text-sm text-slate-300">Select a school to edit its details or change its status.</p>}
          {!filteredSchools.length && <p className="mt-4">No schools match this search.</p>}
          <div className="mt-3 divide-y divide-white/10">
            {filteredSchools.map(school => (
              <details key={school.id}>
                <summary className="cursor-pointer py-4">
                  <span className="mr-3 font-semibold">{school.name}</span>
                  <span className={school.is_active ? "status is-positive" : "status"}>{school.is_active ? "Active" : "Inactive"}</span>
                  <span className="mt-1 block text-sm text-slate-300">
                    {school.city}, {school.state} · {school.region} · Division {school.division}
                  </span>
                </summary>
                <p className="mb-4 text-sm text-slate-300">Discord role · {school.discord_role_id ?? "Not configured"}</p>
                {data.isLeadership && (
                  <form key={[school.city, school.state, school.region, school.division].join("|")} className="mb-6 space-y-4" onSubmit={e => {
                    e.preventDefault();
                    void confirmAction("Save these changes to " + school.name + "?", "Save changes", {
                      ...Object.fromEntries(new FormData(e.currentTarget)),
                      action: "update_school",
                      id: school.id,
                    });
                  }}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="portal-field">City<input name="city" defaultValue={school.city} required /></label>
                      <label className="portal-field">State<input name="state" defaultValue={school.state} required /></label>
                      <label className="portal-field">Region
                        <select name="region" defaultValue={school.region}>{regions.map(r => <option key={r}>{r}</option>)}</select>
                      </label>
                      <label className="portal-field">Division
                        <select name="division" defaultValue={school.division}>{divisions.map(d => <option key={d}>{d}</option>)}</select>
                      </label>
                    </div>
                    <div className="portal-actions">
                      <button className="button button-primary" disabled={disabled}>Save changes</button>
                      <button type="reset" className="button button-quiet" disabled={disabled}>Reset</button>
                      <button type="button" className="button button-outline"
                        disabled={disabled || (school.is_active && (!coaches || !activeSignings || data.coachIssues.length > 0))}
                        onClick={() => {
                          const action = school.is_active ? "Deactivate" : "Activate";
                          void confirmAction(action + " " + school.name + "?", action, {
                            action: "set_school_active", id: school.id, is_active: !school.is_active,
                          });
                        }}
                      >{school.is_active ? "Deactivate" : "Activate"} school</button>
                    </div>
                  </form>
                )}
              </details>
            ))}
          </div>
        </div>
      </PortalSection>

      <PortalSection id="applications">
        <div className="portal-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">Player applications</h2>
            <label className="portal-field">
              <span className="sr-only">Application status</span>
              <select disabled={!filteredApplications} value={applicationFilter} onChange={e => setApplicationFilter(e.target.value)}>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>
          </div>
          <p className="mt-2 text-sm text-slate-300">Players must accept an offer to join a roster.</p>
          <div className="mt-5 divide-y divide-white/10">
            {!filteredApplications && <p className="text-amber-200">Player applications are unavailable.</p>}
            {filteredApplications?.length === 0 && <p>No {applicationFilter} applications.</p>}
            {filteredApplications?.map(application => {
              const identity = identityFor(application.discord_user_id);
              return (
                <details key={application.id}>
                  <summary className="cursor-pointer py-4">
                    <strong className="mr-3">{application.roblox_username}</strong>
                    <span className="status capitalize">{application.status}</span>
                    <span className="mt-1 block text-sm text-slate-300">
                      {application.school} · {application.grade} · {application.position}
                    </span>
                  </summary>
                  <div className="mb-5 space-y-3 text-sm">
                    <p>Discord · {identity?.discord_username ?? "Unavailable"} · Jersey · {application.jersey_number ?? "Not selected"}</p>
                    <AccountHistory identity={identity} />
                    <p className="whitespace-pre-wrap wrap-anywhere">{application.introduction}</p>
                    {application.status === "pending" && (
                      <button disabled={disabled || unavailable.has("identities")} className="button button-outline"
                        onClick={() => confirmAction("Reject the application from " + application.roblox_username + " for " + application.school + "?", "Reject application", {
                          action: "reject_application", application_id: application.id,
                        })}
                      >Reject application</button>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </PortalSection>

      <PortalSection id="coaches">
        <div className="portal-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">Head coaches</h2>
            <button className="button button-outline" disabled={disabled} onClick={() => refreshData()}>Refresh assignments</button>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            Each head coach needs the Head Coach role and exactly one mapped school role. Resolve conflicts in Discord, then refresh.
          </p>
          <h3 className="mt-6 mb-2 font-bold">Head coach requests</h3>
          {!candidates ? <p className="text-amber-200">Head coach requests are unavailable.</p>
            : !candidates.length && <p className="text-slate-300">No pending requests.</p>}
          <div className="portal-list">
            {candidates?.map(candidate => (
              <div className="portal-row" key={candidate.applicant + candidate.school}>
                <div>
                  <strong>{identityName(candidate.applicant)}</strong> · {candidate.school}
                  <details className="mt-1 text-sm text-slate-300">
                    <summary className="cursor-pointer py-2">Connection history</summary>
                    <AccountHistory identity={identityFor(candidate.applicant)} />
                  </details>
                </div>
                <button className="button button-outline" disabled={disabled || unavailable.has("identities") || !coaches}
                  onClick={() => confirmAction("Decline the request from " + identityName(candidate.applicant) + " for " + candidate.school + "?", "Decline request", {
                    action: "decline_coach", school: candidate.school, discord_user_id: candidate.applicant, is_head_coach: true,
                  })}
                >Decline request</button>
              </div>
            ))}
          </div>
          <h3 className="mt-6 mb-2 font-bold">Current assignments</h3>
          {!coaches ? <p className="text-amber-200">Head coach assignments are unavailable.</p>
            : !coaches.length ? <p>No current assignments.</p> : (
              <div className="table-scroll">
                <table className="portal-table">
                  <thead><tr><th scope="col">Username</th><th scope="col">School</th></tr></thead>
                  <tbody>
                    {coaches.map(coach => (
                      <tr key={coach.discord_user_id + coach.school}>
                        <td>{identityName(coach.discord_user_id)}</td><td>{coach.school}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </PortalSection>

      <PortalSection id="rosters">
        <div className="portal-panel">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">Active signings</h2>
            <label className="portal-field max-w-full">
              <span className="sr-only">Search by username or school</span>
              <input type="search" placeholder="Username or school" value={signingSearch} onChange={e => setSigningSearch(e.target.value)} />
            </label>
          </div>
          {!filteredSignings ? <p className="text-amber-200">Player signings are unavailable.</p>
            : !filteredSignings.length ? <p>{activeSignings?.length ? "No signings match this search." : "No active signings yet."}</p> : (
              <div className="table-scroll">
                <table className="portal-table">
                  <thead><tr><th scope="col">Username</th><th scope="col">School</th><th scope="col">Signed</th></tr></thead>
                  <tbody>
                    {filteredSignings.map(signing => (
                      <tr key={signing.id}>
                        <td>{signing.username ?? "Identity unavailable"}</td><td>{signing.school}</td>
                        <td>{new Date(signing.signed_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </PortalSection>

      {data.isLeadership && <>
        <PortalSection id="channels"><DiscordChannelSettings /></PortalSection>
        <PortalSection id="roles">
          <div className="portal-panel">
            <h2 className="portal-title">Discord school roles</h2>
            <p className="mt-2 text-sm text-slate-300">{uniqueMappings} distinct roles mapped across {activeSchools.length} active schools.</p>
            <div className="my-5">
              <button className="button button-primary" disabled={disabled}
                onClick={() => confirmAction("Match school roles from Discord and save the verified mappings?", "Match school roles", {action: "syncschools"})}
              >Match Discord school roles</button>
            </div>
            <div className="table-scroll">
              <table className="portal-table">
                <thead><tr><th scope="col">School</th><th scope="col">Discord role ID</th></tr></thead>
                <tbody>
                  {data.schools.map(s => (
                    <tr key={s.id}>
                      <td>{s.name}{!s.is_active && " · Inactive"}</td><td>{s.discord_role_id ?? "Not configured"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </PortalSection>
        <PortalSection id="controls">
          <div className="portal-panel">
            <h2 className="portal-title">Registration and rosters</h2>
            <p className="mt-2 text-sm text-slate-300">Changes to league controls are logged.</p>
            {!controlsAvailable ? <p className="mt-4 text-amber-200">League controls are unavailable.</p> : <>
              <div className="portal-row">
                <div>
                  <h3 className="font-bold">Player registration</h3>
                  <p className="text-sm text-slate-300">Entire league · {registrationOpen === undefined ? "Unavailable" : registrationOpen ? "Open" : "Closed"}</p>
                </div>
                {registrationOpen !== undefined && (
                  <button className="button button-outline" disabled={disabled}
                    onClick={() => confirmAction(
                      registrationOpen ? "Close player applications?" : "Open player applications to verified members?",
                      registrationOpen ? "Close registration" : "Open registration",
                      { action: "control", operation: "registration", enabled: !registrationOpen }
                    )}
                  >{registrationOpen ? "Close" : "Open"} registration</button>
                )}
              </div>
              <h3 className="mt-6 font-bold">Roster permissions</h3>
              <p className="mt-1 mb-4 text-sm text-slate-300">A league or division closure overrides school permissions.</p>
              <label className="portal-field">Apply changes to
                <select value={scope} onChange={e => setScope(e.target.value)}>
                  <option value="league">Entire league</option>
                  {divisions.map(d => <option value={d} key={d}>Division {d}</option>)}
                  {data.schools.map(s => <option key={s.id} value={"school:" + s.id}>{s.name}</option>)}
                </select>
              </label>
              {["recruitment", "release"].map(operation => {
                const enabled = data.controls.find(c => c.scope === scope && c.operation === operation)?.enabled ?? scope !== "league";
                const target = scope === "league" ? "the entire league" : divisions.includes(scope) ? "Division " + scope
                  : data.schools.find(s => "school:" + s.id === scope)?.name;
                const label = (enabled ? "Disable " : "Enable ") + operation;
                return (
                  <div className="portal-row" key={operation}>
                    <div>
                      <h4 className="font-semibold capitalize">{operation}</h4>
                      <span className={enabled ? "status is-positive" : "status"}>{enabled ? "Enabled" : "Disabled"}</span>
                    </div>
                    <button className="button button-outline" disabled={disabled || !target}
                      onClick={() => confirmAction(label + " for " + target + "?", label, { action: "control", operation, scope, enabled: !enabled })}
                    >{label}</button>
                  </div>
                );
              })}
            </>}
          </div>
        </PortalSection>
      </>}
      </div>
    </>
  );
}
