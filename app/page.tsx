
const regions = [
  { name: "South", schools: 8, code: "01" },
  { name: "Midwest", schools: 8, code: "02" },
  { name: "Northeast", schools: 8, code: "03" },
  { name: "West", schools: 8, code: "04" },
];

const features = [
  { title: "National Rankings", detail: "Track every school's national and regional standing.", number: "01" },
  { title: "Schools & Players", detail: "Explore school rosters and player profiles.", number: "02" },
  { title: "Schedule & Scores", detail: "Follow weekly matchups and official results.", number: "03" },
  { title: "Statistics", detail: "Explore player performance and team analytics.", number: "04" },
];

export default function Home() {
  return (
    <main className="flex-1 bg-[#080d18] text-white">

      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_35%,rgba(190,25,45,0.22),transparent_48%)]" />
        <div className="absolute right-[-8%] top-[-30%] h-[650px] w-[650px] rounded-full border border-white/[0.04]" />
        <div className="absolute right-[-3%] top-[-20%] h-[550px] w-[550px] rounded-full border border-white/[0.05]" />

        <div className="relative mx-auto grid max-w-[1400px] items-center gap-12 px-6 py-24 lg:grid-cols-[1.2fr_0.8fr] lg:px-10 lg:py-32">
          <div>
            <div className="mb-8 flex items-center gap-3">
              <span className="h-px w-10 bg-red-500" />
              <span className="text-xs font-bold tracking-[0.3em] text-red-400">ONE NATION. ONE GAME.</span>
            </div>

            <h1 className="max-w-3xl text-6xl font-black leading-[0.95] tracking-tight sm:text-7xl lg:text-[88px]">
              THE GAME
              <br />
              <span className="text-red-500">GOES</span> NATIONAL.
            </h1>

            <p className="mt-8 max-w-xl text-base leading-8 text-slate-400 sm:text-lg">
              Thirty-two schools. Four regions. One national stage.
              Welcome to the National High School Basketball Association.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <a href="#schools" className="rounded-md bg-red-600 px-7 py-4 text-sm font-bold transition hover:bg-red-500">
                EXPLORE THE LEAGUE ↗
              </a>
              <a href="/rankings" className="rounded-md border border-white/20 px-7 py-4 text-sm font-bold transition hover:border-white/50">
                VIEW RANKINGS
              </a>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute inset-0 rounded-full bg-red-600/10 blur-3xl" />
            <div className="relative flex aspect-square flex-col items-center justify-center rounded-full border border-white/10 bg-gradient-to-br from-[#172238] to-[#0b111e] shadow-2xl">
              <div className="absolute inset-5 rounded-full border border-white/10" />
              <div className="absolute inset-12 rounded-full border border-dashed border-white/10" />
              <div className="text-sm font-bold tracking-[0.5em] text-slate-400">NATIONAL</div>
              <div className="my-3 text-8xl font-black italic tracking-tighter text-white sm:text-9xl">NHBA</div>
              <div className="h-1 w-20 bg-red-500" />
              <div className="mt-5 text-xs font-bold tracking-[0.35em] text-slate-400">ONE NATION. ONE GAME.</div>
              <div className="absolute bottom-12 text-[10px] font-semibold tracking-[0.3em] text-slate-500">ESTABLISHING THE STANDARD</div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 bg-[#0d1422]">
        <div className="mx-auto grid max-w-[1400px] grid-cols-2 divide-x divide-y divide-white/10 px-6 sm:grid-cols-4 sm:divide-y-0 lg:px-10">
          {[
            ["32", "FOUNDING SCHOOLS"],
            ["04", "NATIONAL REGIONS"],
            ["14", "REGULAR-SEASON GAMES"],
            ["02", "COMPETING DIVISIONS"],
          ].map(([value, label]) => (
            <div key={label} className="px-5 py-8 sm:py-10">
              <div className="text-4xl font-black tracking-tight">{value}</div>
              <div className="mt-2 text-[10px] font-bold tracking-[0.18em] text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="rankings" className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="text-xs font-bold tracking-[0.25em] text-red-400">THE NATIONAL PICTURE</div>
            <h2 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">LEAGUE CENTER</h2>
            <p className="mt-3 text-sm text-slate-400">The latest from across the NHBA.</p>
          </div>
          <span className="rounded-full border border-white/10 px-4 py-2 text-xs font-semibold text-slate-400">
            SEASON 01 · PRESEASON
          </span>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#101a2b] p-7 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold tracking-wide">NATIONAL RANKINGS</h3>
              <span className="text-xs text-slate-500">DIVISION I + II</span>
            </div>
            <div className="mt-8 flex min-h-44 flex-col items-center justify-center rounded-lg border border-dashed border-white/10 bg-[#0b1220] text-center">
              <div className="text-3xl text-slate-600">◎</div>
              <p className="mt-3 font-bold text-slate-300">Rankings have not been released</p>
              <p className="mt-2 text-xs text-slate-500">Official rankings begin after verified games.</p>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#101a2b] p-7">
            <h3 className="font-bold tracking-wide">SEASON STATUS</h3>
            <div className="mt-8 text-3xl font-black">PRESEASON</div>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Founding schools established. Season structure in development.
            </p>
            <div className="mt-8 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-1/4 rounded-full bg-red-500" />
            </div>
            <div className="mt-3 text-xs text-slate-500">League setup in progress</div>
          </div>
        </div>
      </section>

      <section id="schools" className="border-y border-white/10 bg-[#0d1422]">
        <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10">
          <div className="text-xs font-bold tracking-[0.25em] text-red-400">COAST TO COAST</div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <h2 className="text-4xl font-black tracking-tight sm:text-5xl">FOUR REGIONS. ONE LEAGUE.</h2>
            <span className="text-sm text-slate-500">32 founding schools</span>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {regions.map((region) => (
              <div key={region.name} className="group rounded-xl border border-white/10 bg-[#101a2b] p-6 transition hover:-translate-y-1 hover:border-red-500/50">
                <div className="text-xs font-bold tracking-widest text-red-400">REGION {region.code}</div>
                <h3 className="mt-10 text-2xl font-black">{region.name.toUpperCase()}</h3>
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-5">
                  <span className="text-xs text-slate-500">FOUNDING SCHOOLS</span>
                  <span className="text-xl font-black">{region.schools}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="schedule" className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10">
        <div className="text-xs font-bold tracking-[0.25em] text-red-400">WEEKLY COMPETITION</div>
        <h2 className="mt-3 text-4xl font-black tracking-tight">SCHEDULE & SCORES</h2>
        <div className="mt-9 rounded-xl border border-white/10 bg-[#101a2b] p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold">REGULAR SEASON</div>
              <div className="mt-1 text-xs text-slate-500">14 rounds · 16 matchups per round</div>
            </div>
            <span className="rounded-full bg-white/5 px-4 py-2 text-xs font-bold text-slate-400">SCHEDULE PENDING</span>
          </div>
          <div className="mt-8 border-t border-white/10 pt-8 text-center">
            <p className="font-bold text-slate-300">Weekly matchups will appear here.</p>
            <p className="mt-2 text-sm text-slate-500">Coaches coordinate game dates and times after NHBA assigns opponents.</p>
          </div>
        </div>
      </section>

      <section id="statistics" className="border-y border-white/10 bg-[#0d1422]">
        <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10">
          <div className="text-xs font-bold tracking-[0.25em] text-red-400">BEYOND THE SCOREBOARD</div>
          <h2 className="mt-3 text-4xl font-black tracking-tight">BUILT ON PERFORMANCE.</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-slate-400">
            Player statistics, team analytics, official records, and competitive history all in one place.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <div key={feature.number} className="rounded-xl border border-white/10 bg-[#101a2b] p-6">
                <div className="text-xs font-bold text-red-400">{feature.number} / NHBA</div>
                <h3 className="mt-8 text-lg font-black">{feature.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-400">{feature.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="championships" className="mx-auto max-w-[1400px] px-6 py-24 text-center lg:px-10">
        <div className="text-xs font-bold tracking-[0.3em] text-red-400">THE ROAD TO NATIONALS</div>
        <h2 className="mt-4 text-4xl font-black tracking-tight sm:text-6xl">EARN YOUR PLACE.</h2>
        <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-400">
          Regional championships. National qualification. Two divisions competing for the ultimate title.
        </p>
        <div className="mt-9 inline-flex rounded-md border border-white/15 px-6 py-3 text-xs font-bold tracking-widest text-slate-300">
          CHAMPIONSHIP DETAILS COMING SOON
        </div>
      </section>

    </main>
  );
}
