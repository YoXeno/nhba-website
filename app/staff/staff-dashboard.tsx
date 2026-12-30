"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GameReports from "../coach/game-reports";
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

const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#080d18] px-3 py-2 text-sm text-white outline-none focus:border-red-500";

const buttonClass =
  "rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-50";

export default function StaffDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [scope, setScope] = useState("league");
  const [section, setSection] = useState("Overview");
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

  async function editSchool(school: School) {
    const city = window.prompt("City:", school.city);
    if (city === null) return;

    const state = window.prompt("State:", school.state);
    if (state === null) return;

    const region = window.prompt(
      "Region (South, West, Midwest, Northeast):",
      school.region,
    );
    if (region === null) return;

    const division = window.prompt("Division (I or II):", school.division);
    if (division === null) return;

    await performAction({
      action: "update_school",
      id: school.id,
      city,
      state,
      region,
      division,
    });
  }

  if (!data) {
    return loading ? (
      <p role="status" className="py-12 text-gray-400">Checking staff access…</p>
    ) : (
      <div className="space-y-4 py-12">
        <p role="alert">{message}</p>
        <button className={buttonClass} onClick={() => refreshData()}>Try again</button>
      </div>
    );
  }

  const unavailable = new Set(data.unavailable);
  const canManageControls = data.isLeadership && !unavailable.has("controls");
  const registrationOpen = data.controls.find(c => c.operation === "registration" && c.scope === "league")?.enabled;
  const candidates = unavailable.has("candidates") ? [] : data.candidates.filter(candidate => candidate.head !== false);
  const pendingCount = unavailable.has("applications") ? null : data.applications.filter(
    (item) => item.status === "pending",
  ).length;

  const activeSignings = unavailable.has("signings") ? null : data.signings.filter(
    (item) => item.status === "active",
  );
  const coaches = unavailable.has("coaches") ? null : data.coaches;
  const activeSchools = data.schools.filter(s=>s.is_active);
  const groups = ["South","West","Midwest","Northeast"].flatMap(region=>["I","II"].map(division=>
    activeSchools.filter(s=>s.region===region && s.division===division).length));
  const mapped = activeSchools.filter(s=>s.discord_role_id && /^\d{15,22}$/.test(s.discord_role_id));
  const uniqueMappings = new Set(mapped.map(s=>s.discord_role_id)).size;
  const activeNames = new Set(activeSchools.map(s=>s.name));
  const headSchools = new Set(coaches?.filter(c=>c.is_head_coach && activeNames.has(c.school)).map(c=>c.school));

  const filteredSchools = data.schools.filter((school) =>
    `${school.name} ${school.city} ${school.state}`
      .toLowerCase()
      .includes(schoolSearch.toLowerCase()),
  );

  const filteredApplications = unavailable.has("applications") ? null : data.applications.filter(
    (item) => item.status === applicationFilter,
  );

  const linkHistory = (discordId: string | null) => {
    const identity = data.identities.find(item => item.discord_user_id === discordId);
    if (!identity || unavailable.has("identities")) return null;
    return <p className="mt-2 text-sm text-slate-400">
      Discord account created {identity.discordCreated ?? "unknown"} · Roblox linked {identity.linked ?? "unknown"} · Last verified {identity.verified ?? "unknown"}
    </p>;
  };

  const identityName = (discordId: string | null) => {
    if (!discordId) return "Discord not linked";
    if (unavailable.has("identities")) return "Linked username unavailable";

    const identity = data.identities.find(
      (item) => item.discord_user_id === discordId,
    );

    return identity?.roblox_username ?? identity?.discord_username ?? "Linked username unavailable";
  };

  const navItems = [
    "Overview",
    "Schools",
    "Applications",
    "Coaches",
    "Players & Rosters",
    "Game reports",
    ...(data.isLeadership ? ["Discord channels"] : []),
  ];

  return (
    <div className="mt-10">
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-5">
        {navItems.map((item) => (
          <button
            key={item}
            onClick={() => setSection(item)}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
              section === item
                ? "bg-red-600 text-white"
                : "bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {message && (
        <div role="status" className="mt-5 rounded-xl border border-white/10 bg-[#101827] p-4 text-sm text-gray-200">
          {message}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-gray-400">Loading league data...</p>
      ) : (
        <>
          {(unavailable.size > 0 || !!data.warnings?.length) && (
            <aside role="alert" className="mt-6 rounded-xl border border-amber-400/40 bg-amber-400/5 p-5 text-amber-100">
              <h2 className="font-bold">Some staff data could not be loaded</h2>
              {unavailable.size > 0 && (
                <p className="mt-2">Unavailable data includes {Array.from(unavailable).join(", ")}.</p>
              )}
              {data.warnings?.map((warning, i) => <p className="mt-2" key={i}>{warning}</p>)}
              <button className={buttonClass + " mt-4"} disabled={busy} onClick={() => refreshData()}>Try again</button>
            </aside>
          )}
          {data.coachIssues.length > 0 && (
            <aside role="alert" className="mt-6 rounded-xl border border-amber-400/40 bg-amber-400/5 p-5 text-amber-100">
              <h2 className="font-bold">Coaching assignments need review</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {data.coachIssues.map((issue, i) => <li key={i}>{issue}</li>)}
              </ul>
            </aside>
          )}
          {section === "Game reports" && <GameReports school={null} />}
          {section === "Discord channels" && data.isLeadership && <DiscordChannelSettings />}
          {section === "Overview" && (
            <>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Active Schools", activeSchools.length],
                  ["Pending Applications", pendingCount],
                  ["Active Signings", activeSignings?.length],
                  ["Official Coaches", coaches?.length],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/10 bg-[#101827] p-6"
                  >
                    <p className="text-sm text-gray-400">{label}</p>
                    {value == null
                      ? <p className="mt-3 text-lg font-bold text-amber-200">Unavailable</p>
                      : <p className="mt-3 text-4xl font-black">{value}</p>}
                  </div>
                ))}
              </div>

              <section className="mt-7 rounded-2xl border border-white/10 bg-[#101827] p-6" aria-labelledby="launch-readiness">
                <h2 id="launch-readiness" className="text-xl font-bold">Launch readiness</h2>
                <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div><dt className="text-sm text-gray-400">Competition field</dt>
                    <dd className="font-bold">{groups.every(count=>count===4) && activeSchools.length===32 ? "32 schools · Field complete" : "School distribution needs review"}</dd></div>
                  <div><dt className="text-sm text-gray-400">Distinct Discord school mappings</dt>
                    <dd className="font-bold">{uniqueMappings} / {activeSchools.length}</dd></div>
                  <div><dt className="text-sm text-gray-400">Schools with confirmed head coaches</dt>
                    <dd className="font-bold">{coaches ? `${headSchools.size} / ${activeSchools.length}` : "Unavailable"}</dd></div>
                  {(["registration","recruitment","release"] as const).map(operation=>{
                    const enabled = unavailable.has("controls") ? undefined : data.controls.find(c=>c.operation===operation && c.scope==="league")?.enabled;
                    return <div key={operation}><dt className="text-sm capitalize text-gray-400">{operation} · League-wide</dt>
                      <dd className="font-bold">{enabled===undefined ? "Unavailable" : enabled ? "Enabled — check scope restrictions" : "Closed"}</dd></div>;
                  })}
                </dl>
                <button className={buttonClass+" mt-5"} onClick={()=>setSection("Game reports")}>Review competition progress</button>
              </section>

              <div className="mt-7 rounded-2xl border border-white/10 bg-[#101827] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">League Operations</h2>
                    {data.isLeadership && (
                      <button className={buttonClass + " mt-4"} disabled={busy} onClick={() => void performAction({ action: "syncschools" })}>Match Discord school roles</button>
                    )}
                    {canManageControls && <div className="mt-4 flex flex-wrap gap-3">
                      <select className={inputClass} aria-label="Roster control scope" value={scope} onChange={e => setScope(e.target.value)}>
                        <option value="league">Entire league</option><option value="I">Division I</option><option value="II">Division II</option>
                        {data.schools.map(s => <option key={s.id} value={"school:" + s.id}>{s.name}</option>)}
                      </select>
                      {["recruitment", "release"].map(operation => {
                        const enabled = data.controls.find(c => c.scope === scope && c.operation === operation)?.enabled ?? scope !== "league";
                        return <button key={operation} disabled={busy} className={buttonClass} onClick={() => {
                          if (window.confirm("Change " + operation + " for the selected scope?")) void performAction({ action: "control", operation, scope, enabled: !enabled });
                        }}>{enabled ? "Disable" : "Enable"} {operation}</button>;
                      })}
                      <p className="text-sm text-gray-300">A league or division closure overrides school permissions. Registration is league-wide.</p>
                    </div>}
                    {canManageControls && registrationOpen !== undefined && (
                      <button disabled={busy} className={buttonClass + " mt-4"} onClick={() => {
                        if (window.confirm(registrationOpen ? "Close player applications?" : "Open player applications to verified members?")) {
                          void performAction({ action: "control", operation: "registration", enabled: !registrationOpen });
                        }
                      }}>{registrationOpen ? "Close" : "Open"} player registration</button>
                    )}
                    {data.isLeadership && !canManageControls && <p className="mt-3 text-amber-200">League controls are unavailable.</p>}
                    <p className="mt-1 text-sm text-gray-400">
                      {data.isLeadership ? "Changes to league controls are logged." : "Only Founders and Overseers can change league controls."}
                    </p>
                  </div>
                  <button className={buttonClass} onClick={() => refreshData()}>
                    Refresh Data
                  </button>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => setSection("Applications")}
                    className="rounded-xl bg-white/5 p-5 text-left hover:bg-white/10"
                  >
                    <p className="font-bold">Review Applications</p>
                    <p className="mt-1 text-sm text-gray-400">
                      {pendingCount === null ? "Applications unavailable" : `${pendingCount} awaiting review`}
                    </p>
                  </button>

                  <button
                    onClick={() => setSection("Schools")}
                    className="rounded-xl bg-white/5 p-5 text-left hover:bg-white/10"
                  >
                    <p className="font-bold">Manage Schools</p>
                    <p className="mt-1 text-sm text-gray-400">
                      {data.schools.length} schools in the database
                    </p>
                  </button>
                </div>
              </div>
            </>
          )}

          {section === "Schools" && (
            <div className="mt-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black">School Management</h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Review school information and Discord role mappings.
                  </p>
                </div>
                <input
                  className={`${inputClass} max-w-xs`}
                  placeholder="Search schools..."
                  value={schoolSearch}
                  onChange={(event) => setSchoolSearch(event.target.value)}
                />
              </div>

              <div className="mt-5 space-y-3">
                {filteredSchools.map((school) => (
                  <div
                    key={school.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#101827] p-5"
                  >
                    <div>
                      <h3 className="font-bold">{school.name}</h3>
                      <p className="mt-1 text-sm text-gray-400">
                        {school.city}, {school.state} · {school.region} · Division {school.division}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Discord role: {school.discord_role_id ?? "Not configured"}
                      </p>
                      <p className={`mt-2 text-xs font-bold ${school.is_active ? "text-green-400" : "text-red-400"}`}>
                        {school.is_active ? "ACTIVE" : "INACTIVE"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        disabled={busy}
                        className="rounded-lg bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20"
                        onClick={() => editSchool(school)}
                      >
                        Edit
                      </button>
                      {data.isLeadership && <button
                        disabled={busy || (school.is_active && (!coaches || !activeSignings || data.coachIssues.length > 0))}
                        className="rounded-lg border border-white/10 px-3 py-2 text-sm font-bold hover:bg-white/10 disabled:opacity-50"
                        onClick={() =>
                          performAction({
                            action: "set_school_active",
                            id: school.id,
                            is_active: !school.is_active,
                          })
                        }
                      >
                        {school.is_active ? "Deactivate" : "Activate"}
                      </button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "Applications" && (
            <div className="mt-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black">Player Applications</h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Review player applications. Players must accept an offer to join a roster.
                  </p>
                </div>

                <select
                  className={inputClass + " max-w-48"}
                  disabled={!filteredApplications}
                  value={applicationFilter}
                  onChange={(event) => setApplicationFilter(event.target.value)}
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="mt-5 space-y-4">
                {!filteredApplications && <p className="text-amber-200">Player applications are unavailable.</p>}
                {filteredApplications?.map((application) => (
                  <div
                    key={application.id}
                    className="rounded-2xl border border-white/10 bg-[#101827] p-6"
                  >
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold">{application.roblox_username}</h3>
                        <p className="mt-1 text-sm text-gray-400">
                          {application.school} · {application.grade}
                        </p>
                      </div>
                      <span className="h-fit rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase">
                        {application.status}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 text-sm text-gray-300 sm:grid-cols-2">
                      <p>Roblox: {application.roblox_username}</p>
                      <p>Discord: {data.identities.find(item => item.discord_user_id === application.discord_user_id)?.discord_username ?? "Unavailable"}</p>
                      <p>Position: {application.position}</p>
                      <p>Jersey: {application.jersey_number ?? "Not selected"}</p>
                    </div>

                    {linkHistory(application.discord_user_id)}
                    <p className="mt-4 rounded-lg bg-[#080d18] p-4 text-sm leading-6 text-gray-400">
                      {application.introduction}
                    </p>

                    {application.status === "pending" && (
                      <div className="mt-5 flex flex-wrap gap-2">

                        <button
                          disabled={busy || unavailable.has("identities")}
                          className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                          onClick={() => {
                            if (window.confirm(`Reject ${application.roblox_username}'s application?`)) {
                              void performAction({
                                action: "reject_application",
                                application_id: application.id,
                              });
                            }
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {filteredApplications?.length === 0 && (
                  <p className="rounded-xl bg-[#101827] p-6 text-gray-400">
                    No {applicationFilter} applications.
                  </p>
                )}
              </div>
            </div>
          )}

          {section === "Coaches" && (
            <div className="mt-7">
              <h2 className="text-2xl font-black">Head coaches</h2>
              <p className="mt-1 text-sm text-gray-400">
                Discord determines team access. A head coach needs the Head Coach role and exactly one mapped school role.
                Resolve conflicting roles in Discord, then refresh this list.
              </p>
              <button className={buttonClass + " mt-4"} disabled={busy} onClick={() => refreshData()}>Refresh assignments</button>
              <div className="mt-5 rounded-2xl border border-white/10 bg-[#101827] p-6">
                <h3 className="font-bold">Head coach requests</h3>
                {unavailable.has("candidates")
                  ? <p className="mt-2 text-amber-200">Head coach requests are unavailable.</p>
                  : !candidates.length && <p className="mt-2 text-gray-300">No pending requests.</p>}
                {candidates.map(c => (
                  <div className="my-4 flex flex-wrap items-center gap-3" key={c.applicant + c.school}>
                    <div>{identityName(c.applicant)} · {c.school}{linkHistory(c.applicant)}</div>
                    <button disabled={busy || unavailable.has("identities") || !coaches} className={buttonClass} onClick={() => {
                      if (window.confirm(`Decline this head coach request for ${c.school}?`)) void performAction({
                        action: "decline_coach", school: c.school, discord_user_id: c.applicant, is_head_coach: true,
                      });
                    }}>Decline</button>
                  </div>
                ))}
              </div>

              <div className="mt-5 space-y-3">
                {!coaches && <p className="text-amber-200">Head coach assignments are unavailable.</p>}
                {coaches?.map((coach) => (
                  <div key={`${coach.discord_user_id}-${coach.school}`} className="rounded-xl border border-white/10 bg-[#101827] p-5">
                    <p className="font-bold">{identityName(coach.discord_user_id)}</p>
                    <p className="mt-1 text-sm text-gray-400">{coach.school}</p>
                  </div>
                ))}
                {coaches?.length === 0 && (
                  <p className="rounded-xl bg-[#101827] p-6 text-gray-400">
                    No current head coach assignments found.
                  </p>
                )}
              </div>
            </div>
          )}

          {section === "Players & Rosters" && (
            <div className="mt-7">
              <h2 className="text-2xl font-black">Players & Rosters</h2>
              <p className="mt-1 text-sm text-gray-400">
                Official active signings recorded by NHBA.
              </p>

              <div className="mt-5 space-y-3">
                {!activeSignings && <p className="text-amber-200">Player signings are unavailable.</p>}
                {activeSignings?.map((signing) => (
                  <div
                    key={signing.id}
                    className="flex flex-wrap justify-between gap-3 rounded-xl border border-white/10 bg-[#101827] p-5"
                  >
                    <div>
                      <p className="font-bold">{signing.username ?? "Identity unavailable"}</p>
                      <p className="mt-1 text-sm text-gray-400">{signing.school}</p>
                      <p className="mt-1 text-xs text-gray-500">Signed {new Date(signing.signed_at).toLocaleDateString()}</p>
                    </div>
                    <span className="h-fit rounded-full bg-green-500/10 px-3 py-1 text-xs font-bold text-green-400">
                      ACTIVE SIGNING
                    </span>
                  </div>
                ))}

                {activeSignings?.length === 0 && (
                  <p className="rounded-xl bg-[#101827] p-6 text-gray-400">
                    No active player signings yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
