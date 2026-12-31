"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LeaguePage } from "../league-ui";
import AccountConnectionPanel from "./account-connection-panel";
import { useSchools } from "../schools/use-schools";
import "../portal.css";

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
    <LeaguePage
      eyebrow="Join NHBA"
      title="Player registration"
      description="Connect Discord and Roblox, then apply for a spot on an NHBA roster."
      back={{ href: "/portal", label: "Player portal" }}
    >
      <div className="portal-form grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] lg:gap-10">
        <aside className="space-y-4 lg:col-start-2 lg:row-start-1">
          <h2 className="portal-title">Applications</h2>
          <div role="status" className="space-y-2 text-sm leading-6 text-[var(--muted)]">
            {state === "loading" ? "Checking registration…" : state === "closed" ? (
              <>
                <span className="status">Closed</span>
                <p>Player and head coach applications are closed. You can still link your accounts without applying.</p>
              </>
            ) : state === "open" ? (
              <>
                <span className="status is-positive">Open</span>
                <p>{!accountEligible && "Finish verification to unlock the player application. "}Check your portal for signing offers.</p>
              </>
            ) : (
              <p>We can’t confirm registration is open. Applications are unavailable.{" "}
                <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button>
              </p>
            )}
          </div>
          <nav aria-label="Application links" className="flex flex-wrap gap-x-5 gap-y-3 text-sm font-semibold underline underline-offset-4 lg:grid">
            <Link href="/schools">Browse schools</Link>
            <Link href="/portal#offers">Check signing offers</Link>
            {state === "open" && <Link href="/portal#coaching">Apply to be a head coach</Link>}
          </nav>
        </aside>

        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <AccountConnectionPanel onEligibleChange={setAccountEligible} />

          {state === "open" && accountEligible && (submitted ? (
            <section className="portal-panel space-y-4" role="status" tabIndex={-1} ref={success => { success?.focus(); }}>
              <h2 className="portal-title">Application received</h2>
              <p className="text-[var(--muted)]">
                Your application to <strong className="text-white">{form.school}</strong> is pending review.
                Your verified Roblox and Discord accounts are attached. You join a roster when you accept an offer.
              </p>
              <div className="portal-actions">
                <Link href="/portal#offers" className="button button-primary">Check my offers</Link>
                <button type="button" className="button button-outline" onClick={() => {
                  updateField("school", "");
                  setSubmitted(false);
                }}>Apply to another school</button>
              </div>
            </section>
          ) : (
            <form onSubmit={handleSubmit} aria-busy={isSubmitting} className="portal-panel">
              <fieldset disabled={isSubmitting} className="min-w-0 space-y-5">
                <legend className="portal-title mb-2">Player application</legend>
                <p className="text-sm leading-6 text-[var(--muted)]">
                  We’ll use your verified Roblox username. Choose your NHBA school and in-game grade.
                  Keep your real school and age private.
                </p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="min-w-0 sm:col-span-2">
                    <label className="portal-field">
                      Requested school
                      <select id="school" required value={form.school} onChange={e => updateField("school", e.target.value)}>
                        <option value="">Select a school</option>
                        {directory.schools.map(school => <option key={school.id}>{school.name}</option>)}
                      </select>
                    </label>
                    {directory.status === "loading" && <p role="status">Loading schools…</p>}
                    {(directory.status === "error" || (directory.status === "ready" && !directory.schools.length)) && (
                      <p role="alert">Schools are unavailable. <button type="button" className="underline" onClick={directory.retry}>Try again</button></p>
                    )}
                  </div>
                  <label className="portal-field">
                    League grade
                    <select required id="grade" value={form.grade} onChange={e => updateField("grade", e.target.value)}>
                      <option value="">Select grade</option>
                      {["9th", "10th", "11th", "12th"].map(grade => <option key={grade}>{grade}</option>)}
                    </select>
                  </label>
                  <label className="portal-field">
                    Primary position
                    <select required id="position" value={form.position} onChange={e => updateField("position", e.target.value)}>
                      <option value="">Select position</option>
                      {["Point Guard", "Shooting Guard", "Small Forward", "Power Forward", "Center"].map(position => (
                        <option key={position}>{position}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <details className="border-y border-[var(--line)] py-1">
                  <summary>Jersey, username and introduction (optional)</summary>
                  <div className="grid gap-5 pt-2 pb-5 sm:grid-cols-2">
                    <label className="portal-field">
                      Preferred jersey number
                      <input type="number" min="0" max="99" id="jerseyNumber" value={form.jerseyNumber}
                        placeholder="0–99" onChange={e => updateField("jerseyNumber", e.target.value)} />
                    </label>
                    <label className="portal-field">
                      Practical Basketball username
                      <input id="practicalUsername" maxLength={64} autoComplete="off" value={form.practicalUsername}
                        onChange={e => updateField("practicalUsername", e.target.value)} placeholder="In-game username only" />
                    </label>
                    <div className="sm:col-span-2">
                      <label className="portal-field">
                        Describe your game
                        <textarea rows={4} maxLength={500} id="introduction" value={form.introduction}
                          onChange={e => updateField("introduction", e.target.value)} aria-describedby="intro-privacy"
                          placeholder="Playing style, experience and strengths" />
                      </label>
                      <div className="mt-2 flex justify-between gap-3 text-sm text-[var(--muted)]">
                        <p id="intro-privacy">Leave out real names, age, location and contact details.</p>
                        <span>{form.introduction.length}/500</span>
                      </div>
                    </div>
                  </div>
                </details>

                <div className="text-sm leading-6">
                  <h2 className="mb-2 text-base font-bold">Who can see your application?</h2>
                  <p className="text-[var(--muted)]" id="application-review">
                    NHBA staff can review your application and linked accounts. The school’s head coach can see your
                    verified Roblox username, league grade, position and pending offer status. Accepting an offer
                    puts your Roblox username on the public roster and closes your other offers.
                  </p>
                </div>
                <label className="flex items-start gap-3 text-sm leading-6">
                  <input type="checkbox" required disabled={!form.school} checked={shareConsent}
                    aria-describedby="application-review" onChange={event => setShareConsent(event.target.checked)} className="mt-1" />
                  <span>
                    I agree to share my application and linked account information for roster review as described
                    above with NHBA staff and the head coach of <strong>{form.school || "my selected school"}</strong>.
                  </span>
                </label>
                {submitError && <p role="alert" className="text-sm text-red-200">{submitError}</p>}
                <button type="submit" disabled={!canSubmit} className="button button-primary max-sm:w-full">
                  {isSubmitting ? "Submitting application…" : "Submit player application"}
                </button>
              </fieldset>
            </form>
          ))}
        </div>
      </div>
    </LeaguePage>
  );
}
