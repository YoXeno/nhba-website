"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AccountConnectionPanel from "./account-connection-panel";

import { useSchools } from "../schools/use-schools";

async function registrationStatus(signal?: AbortSignal) {
  const response = await fetch("/api/registration", { cache: "no-store", signal });
  const result = await response.json();
  if (!response.ok || typeof result?.open !== "boolean") throw new Error();
  return result.open ? "open" : "closed";
}

export default function RegisterPage() {
  const [state, setState] = useState<"loading" | "open" | "closed" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    registrationStatus(controller.signal)
      .then(status => { if (!controller.signal.aborted) setState(status); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, []);
  const directory = useSchools();
  const [form, setForm] = useState({
    practicalUsername: "",
    school: "",
    grade: "",
    position: "",
    jerseyNumber: "",
    introduction: "",
  });

  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [accountEligible, setAccountEligible] = useState(false);
  const canSubmit = state === "open" && accountEligible && shareConsent && !isSubmitting &&
    directory.schools.some(s => s.name === form.school);

  function updateField(
    field: keyof typeof form,
    value: string
  ) {
    if (field === "school") setShareConsent(false);
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setIsSubmitting(true);
    setSubmitError("");

    try {
      const response = await fetch("/api/player-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, shareConsent }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        // A staff member may have closed registration while the form was open.
        if (response.status === 409) {
          const status = await registrationStatus().catch(() => "error" as const);
          if (status !== "open") {
            setState(status);
            return;
          }
        }
        setSubmitError(
          result?.error ?? "We couldn't submit your application. Please try again."
        );
        return;
      }

      if (result?.ok !== true) throw new Error();
      setSubmitted(true);
    } catch {
      setSubmitError("We couldn't confirm submission. Check your portal before trying again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/portal"
          className="mb-8 inline-flex rounded-lg border border-white/10 px-4 py-2 text-sm font-semibold text-gray-300 transition hover:bg-white/10 hover:text-white"
        >
          ← Back to Portal
        </Link>

        <div className="mb-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-red-500">
            NHBA Player Applications
          </p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
            Player Registration<span className="text-red-500">.</span>
          </h1>
          <p className="mt-4 max-w-2xl leading-7 text-gray-400">
            Use your Discord and Roblox accounts to apply for a spot on an NHBA roster.
          </p>
          <nav className="registration-policies mt-4 flex flex-wrap items-center gap-x-4 text-sm" aria-labelledby="policies-label">
            <span id="policies-label" className="text-gray-400 max-sm:w-full">League policies</span>
            <Link href="/legal/terms" target="_blank" rel="noopener noreferrer">
              Terms of Service <span aria-hidden="true">↗</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
            <Link href="/legal/privacy" target="_blank" rel="noopener noreferrer">
              Privacy Policy <span aria-hidden="true">↗</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </nav>
        </div>

        {state === "open" ? (
          <Link href="/portal#coaching" className="mb-6 inline-block font-bold underline">Apply to be a head coach</Link>
        ) : (
          <p className="mb-6 rounded-xl bg-white/5 p-6" role="status">
            {state === "loading" ? "Checking registration…" : state === "closed" ?
              "Player and head coach applications are closed. You can still link your accounts. Linking does not submit an application." :
              <>We can’t confirm registration is open. Applications are unavailable. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button></>}
          </p>
        )}
        <AccountConnectionPanel onEligibleChange={setAccountEligible} />

        {state !== "open" ? null : !accountEligible ? (
          <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 text-sm leading-6 text-gray-400">
            Connect Discord and Roblox and complete server verification to unlock the player application.
          </section>
        ) : submitted ? (
          <section className="rounded-2xl border border-green-500/30 bg-[#101827] p-8">
            <div className="mb-5 text-4xl">✓</div>
            <h2 className="text-2xl font-black">Application Received</h2>
            <p className="mt-3 leading-7 text-gray-400">
              Your application is pending review. Check your portal for offers.
              You join a roster only when you accept an offer.
            </p>

            <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-gray-500">
                Requested School
              </p>
              <p className="mt-2 text-lg font-bold">{form.school}</p>
              <p className="mt-2 text-sm text-gray-400">Your verified Roblox and Discord accounts are attached.</p>
            </div>

            <button type="button" className="mt-6 mr-4 underline" onClick={() => {
              updateField("school", ""); setSubmitted(false);
            }}>Apply to another school</button>
            <Link
              href="/portal"
              className="mt-6 rounded-lg bg-red-600 px-5 py-3 text-sm font-bold transition hover:bg-red-500"
            >
              Check my offers
            </Link>
          </section>
        ) : (
          <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
            <fieldset disabled={isSubmitting} className="min-w-0 space-y-8">
              <legend className="sr-only">Player application</legend>
            <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 sm:p-8">
              <div className="mb-7">
                <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                  Section 01
                </p>
                <h2 className="mt-2 text-xl font-black">Player Information</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Use your in-game username only. Keep real names and contact information private.
                </p>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#080d18] p-4 text-sm text-gray-400">
                  Player identity will use the Roblox account verified above. You do not need to type a Roblox username.
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="practicalUsername" className="mb-2 block text-sm font-semibold">
                    Practical Basketball Username
                  </label>
                  <input
                    id="practicalUsername" maxLength={64} value={form.practicalUsername}
                    onChange={(e) => updateField("practicalUsername", e.target.value)}
                    placeholder="Enter your Practical username (optional)"
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none transition focus:border-red-500"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    This optional handle does not replace your verified Roblox username.
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 sm:p-8">
              <div className="mb-7">
                <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                  Section 02
                </p>
                <h2 className="mt-2 text-xl font-black">School & Basketball</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Choose an NHBA school and your league grade. Keep your real school and age private.
                </p>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="school" className="mb-2 block text-sm font-semibold">
                    Requested School *
                  </label>
                  <select
                    required
                    id="school" value={form.school}
                    onChange={(e) => updateField("school", e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-red-500"
                  >
                    <option value="">Select a school</option>
                    {directory.schools.map(({ name: school }) => (
                      <option key={school} value={school}>
                        {school}
                      </option>
                    ))}
                  </select>
                  {directory.status === "loading" && <p role="status">Loading schools…</p>}
                  {(directory.status === "error" || (directory.status === "ready" && !directory.schools.length)) && (
                    <p role="alert">Schools are unavailable. <button type="button" className="underline" onClick={directory.retry}>Try again</button></p>
                  )}
                </div>

                <div>
                  <label htmlFor="grade" className="mb-2 block text-sm font-semibold">
                    League grade *
                  </label>
                  <select
                    required
                    id="grade" value={form.grade}
                    onChange={(e) => updateField("grade", e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-red-500"
                  >
                    <option value="">Select grade</option>
                    {["9th", "10th", "11th", "12th"].map((grade) => (
                      <option key={grade}>{grade}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="position" className="mb-2 block text-sm font-semibold">
                    Primary Position *
                  </label>
                  <select
                    required
                    id="position" value={form.position}
                    onChange={(e) => updateField("position", e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-red-500"
                  >
                    <option value="">Select position</option>
                    {["Point Guard", "Shooting Guard", "Small Forward", "Power Forward", "Center"].map((position) => (
                      <option key={position}>{position}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="jerseyNumber" className="mb-2 block text-sm font-semibold">
                    Preferred Jersey Number
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    id="jerseyNumber" value={form.jerseyNumber}
                    onChange={(e) => updateField("jerseyNumber", e.target.value)}
                    placeholder="Example: 4"
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-red-500"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 sm:p-8">
              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                  Section 03
                </p>
                <h2 className="mt-2 text-xl font-black">Player Introduction</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Share your playing style with NHBA staff. Leave out your real name, age, location and contact details.
                </p>
              </div>

              <label htmlFor="introduction" className="mb-2 block text-sm font-semibold">
                Describe your game (optional)
              </label>
              <textarea
                rows={5}
                maxLength={500}
                id="introduction" value={form.introduction}
                onChange={(e) => updateField("introduction", e.target.value)}
                placeholder="Your playing style, experience, strengths, and what you bring to a team..."
                className="w-full resize-y rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm leading-6 outline-none focus:border-red-500"
              />
              <p className="mt-2 text-right text-xs text-gray-500">
                {form.introduction.length}/500
              </p>
            </section>

            <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-5">
              <p className="text-sm font-bold text-yellow-400">
                Application Review Process
              </p>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                NHBA staff can review your application and linked accounts. The
                school’s head coach can see your verified Roblox username, league
                grade, position and pending offer status in the coach portal.
                Accepting an offer puts your Roblox username on the public roster
                and closes your other offers.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#101827] p-5 text-sm leading-6 text-gray-300">
              <input
                type="checkbox"
                required
                disabled={!form.school}
                checked={shareConsent}
                onChange={(event) => setShareConsent(event.target.checked)}
                className="mt-1 h-4 w-4 accent-red-600"
              />
              <span>
                I agree to share my application and linked account information
                for roster review as described above with NHBA staff and the
                head coach of <strong>{form.school || "my selected school"}</strong>.
              </span>
            </label>

            {submitError ? (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"
              >
                {submitError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full rounded-xl bg-red-600 px-6 py-4 font-bold transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Submitting application..." : "Submit Player Application →"}
            </button>
            </fieldset>
          </form>
        )}
      </div>
    </main>
  );
}
