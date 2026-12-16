
"use client";

import Link from "next/link";
import { useState } from "react";
import AccountConnectionPanel from "./account-connection-panel";

const schools = [
  "Atascocita High School",
  "Peabody Magnet High School",
  "Grayson",
  "Miramar High School",
  "J.L. Mann",
  "Huntsville",
  "John Marshall",
  "Bartlett",
  "Vashon",
  "Princeton",
  "Rockford",
  "Blue Valley North",
  "Whitefish Bay",
  "Bellevue West",
  "Neuqua Valley",
  "Fishers",
  "Mount Vernon",
  "Plainfield",
  "Imhotep Institute Charter",
  "Windsor",
  "Andover",
  "Fort Kent",
  "Mt. Hope",
  "Bedford",
  "Centennial",
  "Russell",
  "Box Elder",
  "Sandia",
  "Chaparral",
  "Rainier Beach",
  "Sunnyslope",
  "Coronado",
];

export default function RegisterPage() {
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

  function updateField(
    field: keyof typeof form,
    value: string
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
        setSubmitError(
          result?.error ?? "We couldn't submit your application. Please try again."
        );
        return;
      }

      setSubmitted(true);
    } catch {
      setSubmitError("We couldn't reach the registration service. Please try again.");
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
            Start your NHBA journey. Complete your player information
            and request consideration for a school roster.
          </p>
          <nav className="registration-policies mt-4 flex flex-wrap items-center gap-x-4 text-sm" aria-labelledby="policies-label">
            <span id="policies-label" className="text-gray-400 max-sm:w-full">Draft policies</span>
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

        <AccountConnectionPanel onEligibleChange={setAccountEligible} />

        {!accountEligible ? (
          <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 text-sm leading-6 text-gray-400">
            Connect Discord and Roblox and complete server verification to unlock the player application.
          </section>
        ) : submitted ? (
          <section className="rounded-2xl border border-green-500/30 bg-[#101827] p-8">
            <div className="mb-5 text-4xl">✓</div>
            <h2 className="text-2xl font-black">Application Received</h2>
            <p className="mt-3 leading-7 text-gray-400">
              Your application is saved with pending status. The NHBA member
              review tools will let the requested school&apos;s coach review it.
            </p>

            <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-gray-500">
                Requested School
              </p>
              <p className="mt-2 text-lg font-bold">{form.school}</p>
              <p className="mt-2 text-sm text-gray-400">Your verified Roblox and Discord accounts are attached.</p>
            </div>

            <Link
              href="/portal"
              className="mt-6 rounded-lg bg-red-600 px-5 py-3 text-sm font-bold transition hover:bg-red-500"
            >
              Return to NHBA Portal
            </Link>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            <section className="rounded-2xl border border-white/10 bg-[#101827] p-6 sm:p-8">
              <div className="mb-7">
                <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                  Section 01
                </p>
                <h2 className="mt-2 text-xl font-black">Player Information</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Tell us who you are.
                </p>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#080d18] p-4 text-sm text-gray-400">
                  Player identity will use the Roblox account verified above. You do not need to type a Roblox username.
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-semibold">
                    Practical Basketball Username
                  </label>
                  <input
                    value={form.practicalUsername}
                    onChange={(e) => updateField("practicalUsername", e.target.value)}
                    placeholder="Enter your Practical username (optional)"
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none transition focus:border-red-500"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    This can be connected to your player profile through
                    the future Discord verification system.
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
                  Select the school you want to represent.
                </p>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-semibold">
                    Requested School *
                  </label>
                  <select
                    required
                    value={form.school}
                    onChange={(e) => updateField("school", e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-red-500"
                  >
                    <option value="">Select a school</option>
                    {schools.map((school) => (
                      <option key={school} value={school}>
                        {school}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    Grade *
                  </label>
                  <select
                    required
                    value={form.grade}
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
                  <label className="mb-2 block text-sm font-semibold">
                    Primary Position *
                  </label>
                  <select
                    required
                    value={form.position}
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
                  <label className="mb-2 block text-sm font-semibold">
                    Preferred Jersey Number
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    value={form.jerseyNumber}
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
                  Give the coach a brief introduction.
                </p>
              </div>

              <label className="mb-2 block text-sm font-semibold">
                Tell us about yourself
              </label>
              <textarea
                rows={5}
                maxLength={500}
                value={form.introduction}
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
                Applications will be reviewed by the requested school&apos;s
                coach and then submitted for league approval. A request
                does not guarantee a roster position.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#101827] p-5 text-sm leading-6 text-gray-300">
              <input
                type="checkbox"
                required
                checked={shareConsent}
                onChange={(event) => setShareConsent(event.target.checked)}
                className="mt-1 h-4 w-4 accent-red-600"
              />
              <span>
                I agree to share this application and my linked Roblox and
                Discord identity with NHBA and the coach at my requested school
                for roster review.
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
              disabled={isSubmitting}
              className="w-full rounded-xl bg-red-600 px-6 py-4 font-bold transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Submitting application..." : "Submit Player Application →"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
