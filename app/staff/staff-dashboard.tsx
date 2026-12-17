"use client";

import { useCallback, useEffect, useState } from "react";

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
  player_auth_user_id: string;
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
  auth_user_id: string;
  discord_user_id: string;
  discord_username: string;
  roblox_username: string | null;
};

type DashboardData = {
  controls: { operation: string; scope: string; enabled: boolean }[];
  schools: School[];
  applications: Application[];
  signings: Signing[];
  coaches: Coach[];
  identities: Identity[];
};

const emptyData: DashboardData = {
  controls: [],
  schools: [],
  applications: [],
  signings: [],
  coaches: [],
  identities: [],
};

const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#080d18] px-3 py-2 text-sm text-white outline-none focus:border-red-500";

const buttonClass =
  "rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-50";

export default function StaffDashboard() {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [section, setSection] = useState("Overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [schoolSearch, setSchoolSearch] = useState("");
  const [applicationFilter, setApplicationFilter] = useState("pending");

  const [coachDiscordId, setCoachDiscordId] = useState("");
  const [coachSchool, setCoachSchool] = useState("");
  const [coachHead, setCoachHead] = useState(false);

  const loadData = useCallback((signal?: AbortSignal) => {
    return fetch("/api/staff/management", { cache: "no-store", signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Unable to load staff data.");
        if (!signal?.aborted) setData(result);
      })
      .catch((error: unknown) => {
        if (!signal?.aborted) {
          setMessage(error instanceof Error ? error.message : "Unable to load data.");
        }
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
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

      const result = await response.json();

      if (!response.ok) throw new Error(result.error ?? "Action failed.");

      await refreshData("Changes saved successfully.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed.");
      return false;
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

    const discordRoleId = window.prompt(
      "School Discord role ID (leave blank if not configured):",
      school.discord_role_id ?? "",
    );
    if (discordRoleId === null) return;

    await performAction({
      action: "update_school",
      id: school.id,
      city,
      state,
      region,
      division,
      discord_role_id: discordRoleId,
    });
  }

  const registrationOpen = data.controls.find(c => c.operation === "registration" && c.scope === "league")?.enabled;
  const pendingCount = data.applications.filter(
    (item) => item.status === "pending",
  ).length;

  const activeSignings = data.signings.filter(
    (item) => item.status === "active",
  ).length;

  const filteredSchools = data.schools.filter((school) =>
    `${school.name} ${school.city} ${school.state}`
      .toLowerCase()
      .includes(schoolSearch.toLowerCase()),
  );

  const filteredApplications = data.applications.filter(
    (item) => item.status === applicationFilter,
  );

  function identityName(discordId: string | null) {
    if (!discordId) return "Discord not linked";

    const identity = data.identities.find(
      (item) => item.discord_user_id === discordId,
    );

    return identity?.discord_username ?? discordId;
  }

  const navItems = [
    "Overview",
    "Schools",
    "Applications",
    "Coaches",
    "Players & Rosters",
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
        <div className="mt-5 rounded-xl border border-white/10 bg-[#101827] p-4 text-sm text-gray-200">
          {message}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-gray-400">Loading league data...</p>
      ) : (
        <>
          {section === "Overview" && (
            <>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Active Schools", data.schools.filter((s) => s.is_active).length],
                  ["Pending Applications", pendingCount],
                  ["Active Signings", activeSignings],
                  ["Official Coaches", data.coaches.length],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/10 bg-[#101827] p-6"
                  >
                    <p className="text-sm text-gray-400">{label}</p>
                    <p className="mt-3 text-4xl font-black">{value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-7 rounded-2xl border border-white/10 bg-[#101827] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">League Operations</h2>
                    {registrationOpen !== undefined && (
                      <button disabled={busy} className={buttonClass + " mt-4"} onClick={() => {
                        if (window.confirm(registrationOpen ? "Close player applications?" : "Open player applications to verified members?")) {
                          void performAction({ action: "control", operation: "registration", enabled: !registrationOpen });
                        }
                      }}>{registrationOpen ? "Close" : "Open"} player registration</button>
                    )}
                    <p className="mt-1 text-sm text-gray-400">
                      Your current NHBA management overview.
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
                      {pendingCount} awaiting review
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
                    Edit school information and Discord role assignments.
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
                      <button
                        disabled={busy}
                        className="rounded-lg border border-white/10 px-3 py-2 text-sm font-bold hover:bg-white/10"
                        onClick={() =>
                          performAction({
                            action: "set_school_active",
                            id: school.id,
                            is_active: !school.is_active,
                          })
                        }
                      >
                        {school.is_active ? "Deactivate" : "Activate"}
                      </button>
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
                  value={applicationFilter}
                  onChange={(event) => setApplicationFilter(event.target.value)}
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="mt-5 space-y-4">
                {filteredApplications.map((application) => (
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
                      <p>Discord: {identityName(application.discord_user_id)}</p>
                      <p>Position: {application.position}</p>
                      <p>Jersey: {application.jersey_number ?? "Not selected"}</p>
                    </div>

                    <p className="mt-4 rounded-lg bg-[#080d18] p-4 text-sm leading-6 text-gray-400">
                      {application.introduction}
                    </p>

                    {application.status === "pending" && (
                      <div className="mt-5 flex flex-wrap gap-2">

                        <button
                          disabled={busy}
                          className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-bold text-red-400 hover:bg-red-500/10"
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

                {filteredApplications.length === 0 && (
                  <p className="rounded-xl bg-[#101827] p-6 text-gray-400">
                    No {applicationFilter} applications.
                  </p>
                )}
              </div>
            </div>
          )}

          {section === "Coaches" && (
            <div className="mt-7">
              <h2 className="text-2xl font-black">Coach Management</h2>
              <p className="mt-1 text-sm text-gray-400">
                Assign official coaches using their connected Discord account.
              </p>

              <div className="mt-5 rounded-2xl border border-white/10 bg-[#101827] p-6">
                <h3 className="font-bold">Assign a Coach</h3>

                <form
                  className="mt-4 grid gap-3 md:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void performAction({
                      action: "assign_coach",
                      discord_user_id: coachDiscordId.trim(),
                      school: coachSchool,
                      is_head_coach: coachHead,
                    }).then((success) => {
                      if (success) {
                        setCoachDiscordId("");
                        setCoachHead(false);
                      }
                    });
                  }}
                >
                  <input
                    className={inputClass}
                    placeholder="Coach Discord User ID"
                    value={coachDiscordId}
                    onChange={(event) => setCoachDiscordId(event.target.value)}
                    required
                  />

                  <select
                    className={inputClass}
                    value={coachSchool}
                    onChange={(event) => setCoachSchool(event.target.value)}
                    required
                  >
                    <option value="">Select school</option>
                    {data.schools.filter((school) => school.is_active).map((school) => (
                      <option key={school.id} value={school.name}>
                        {school.name}
                      </option>
                    ))}
                  </select>

                  <label className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={coachHead}
                      onChange={(event) => setCoachHead(event.target.checked)}
                    />
                    Designate as Head Coach
                  </label>

                  <button disabled={busy} className={buttonClass}>
                    Assign Coach
                  </button>
                </form>
              </div>

              <div className="mt-5 space-y-3">
                {data.coaches.map((coach) => (
                  <div
                    key={`${coach.discord_user_id}-${coach.school}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#101827] p-5"
                  >
                    <div>
                      <p className="font-bold">{identityName(coach.discord_user_id)}</p>
                      <p className="mt-1 text-sm text-gray-400">{coach.school}</p>
                      {coach.is_head_coach && (
                        <p className="mt-1 text-xs font-bold text-red-400">HEAD COACH</p>
                      )}
                    </div>

                    <button
                      disabled={busy}
                      className="rounded-lg border border-red-500/30 px-3 py-2 text-sm font-bold text-red-400 hover:bg-red-500/10"
                      onClick={() => {
                        if (window.confirm(`Remove this coach from ${coach.school}?`)) {
                          void performAction({
                            action: "remove_coach",
                            discord_user_id: coach.discord_user_id,
                            school: coach.school,
                          });
                        }
                      }}
                    >
                      Remove Assignment
                    </button>
                  </div>
                ))}

                {data.coaches.length === 0 && (
                  <p className="rounded-xl bg-[#101827] p-6 text-gray-400">
                    No coaches have been assigned yet.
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
                {data.signings.filter((signing) => signing.status === "active").map((signing) => (
                  <div
                    key={signing.id}
                    className="flex flex-wrap justify-between gap-3 rounded-xl border border-white/10 bg-[#101827] p-5"
                  >
                    <div>
                      {(() => {
                        const player = data.identities.find(
                          (identity) => identity.auth_user_id === signing.player_auth_user_id,
                        );
                        return (
                          <>
                            <p className="font-bold">
                              {player?.roblox_username ?? player?.discord_username ?? "Player identity unavailable"}
                            </p>
                            <p className="mt-1 text-sm text-gray-400">{signing.school}</p>
                            <p className="mt-1 text-xs text-gray-500">
                              Signed {new Date(signing.signed_at).toLocaleDateString()}
                            </p>
                          </>
                        );
                      })()}
                    </div>
                    <span className="h-fit rounded-full bg-green-500/10 px-3 py-1 text-xs font-bold text-green-400">
                      ACTIVE SIGNING
                    </span>
                  </div>
                ))}

                {activeSignings === 0 && (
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
