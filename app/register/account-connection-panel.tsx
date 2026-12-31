"use client";

import { useEffect, useState } from "react";
import { AccountNotice, discordInvite } from "./account-notice";

type AccountStatus = {
  signedIn: boolean;
  discordUsername: string | null;
  robloxUsername: string | null;
  verified: boolean;
  roleSynced: boolean;
  eligible?: boolean;
};

const emptyStatus: AccountStatus = {
  signedIn: false,
  discordUsername: null,
  robloxUsername: null,
  verified: false,
  roleSynced: false,
  eligible: false,
};

const linkingUnavailable = "Account linking is temporarily unavailable. Please try again later.";
const resultMessages: Record<string, string> = {
  setup: linkingUnavailable,
  discord: "Discord sign-in did not finish. Please try again.",
  discord_identity: "We could not confirm the Discord account returned by sign-in.",
  discord_link: "That Discord account is already linked to a different NHBA player.",
  discord_save: "Discord signed in, but NHBA could not save the account link. Please try again.",
  roblox_setup: linkingUnavailable,
  state_error: "The Roblox link expired or could not be confirmed. Please start again.",
  exchange_error: "Roblox could not complete the account link. Please try again.",
  exchange_invalid_client: linkingUnavailable,
  exchange_invalid_grant: "That Roblox approval expired or was already used. Start a fresh Roblox link and approve it promptly.",
  exchange_invalid_request: linkingUnavailable,
  exchange_invalid_scope: linkingUnavailable,
  exchange_unauthorized_client: linkingUnavailable,
  profile_error: "We could not read the Roblox profile. Please try again.",
  discord_required: "Reconnect Discord, then link your Roblox account again.",
  link_conflict: "This NHBA account already has a different Roblox account. Contact league staff.",
  link_failed: "We could not save your link. Please try again.",
  already_linked: "That Roblox account is already linked to another NHBA player.",
  role_pending: "Accounts linked. Join the NHBA Discord and retry server verification below.",
  verified: "Roblox and Discord are linked.",
};

async function readStatus(): Promise<AccountStatus> {
  const response = await fetch("/api/account/status", { cache: "no-store" });
  const result = await response.json();
  if (!response.ok || typeof result?.signedIn !== "boolean") throw new Error();
  return { ...emptyStatus, ...result, eligible: result.signedIn && result.verified === true &&
    result.roleSynced === true && result.eligible === true };
}

export default function AccountConnectionPanel({
  onEligibleChange,
}: {
  onEligibleChange: (eligible: boolean) => void;
}) {
  const [status, setStatus] = useState<AccountStatus>(emptyStatus);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("account_error") ?? params.get("roblox_result");

    readStatus()
      .then((result) => {
        if (!active) return;
        setStatus(result);
        if (code && Object.hasOwn(resultMessages, code) && (code !== "verified" || result.eligible)) {
          setMessage(resultMessages[code]);
        }
      })
      .catch(() => {
        if (active) setUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    onEligibleChange(Boolean(status.eligible));
  }, [onEligibleChange, status.eligible]);

  async function retryVerification() {
    setSyncing(true);
    setMessage("");
    try {
      const response = await fetch("/api/discord/verify", { method: "POST" });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        setStatus(previous => ({ ...previous, eligible: false, roleSynced: false }));
        setMessage(result?.error ?? "Discord verification could not be completed.");
        return;
      }
      const current = await readStatus();
      setStatus(current);
      setMessage(current.eligible ? "Server role confirmed." : "Verification is still pending. Please try again.");
    } catch {
      setStatus(previous => ({ ...previous, eligible: false, roleSynced: false }));
      setMessage("We couldn’t confirm verification. Please try again.");
    } finally {
      setSyncing(false);
    }
  }

  const steps = [
    { title: "Discord", detail: status.discordUsername, done: status.signedIn },
    { title: "Roblox", detail: status.robloxUsername, done: status.verified },
    { title: "NHBA server role", detail: null, done: status.eligible },
  ];
  const next = steps.findIndex(step => !step.done);

  return (
    <section aria-labelledby="accounts-title" className="portal-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="portal-title" id="accounts-title">Account verification</h2>
        {status.eligible && <span className="status is-positive">Verified</span>}
      </div>
      {loading ? (
        <p role="status">Checking your accounts…</p>
      ) : unavailable ? (
        <p role="alert">We couldn’t check your linked accounts. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button></p>
      ) : (
        <>
          <ol className="portal-list wrap-anywhere">
            {steps.map((step, index) => (
              <li key={step.title} className="portal-row" aria-current={index === next ? "step" : undefined}>
                <span className="flex items-center gap-3 font-semibold">
                  <span aria-hidden="true" className="text-sm tabular-nums text-[var(--muted)]">0{index + 1}</span>
                  {step.title}
                </span>
                <span className={step.done ? "text-emerald-300" : index === next ? "status is-warning" : "text-[var(--muted)]"}>
                  {step.done ? step.detail ?? "Verified" : index === next ? "Next step" : "Pending"}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {status.eligible ? (
        <>
          <p className="text-sm text-[var(--muted)]">NHBA checks your current Discord role when you apply.</p>
          <details>
            <summary>Account requirements and policies</summary>
            <AccountNotice />
          </details>
        </>
      ) : (
        <>
          <AccountNotice />
          <p className="text-sm leading-6 text-[var(--muted)]">
            Use your own accounts and keep passwords and sign-in codes private.
            NHBA saves linked IDs and usernames even if you don’t apply. The bot uses your Discord ID to check your server role.
          </p>
        </>
      )}
      {message && <p role="status" className="text-sm leading-6">{message}</p>}
      <div className="portal-actions">
        {!loading && !unavailable && !status.signedIn && (
          <a href="/api/auth/discord" className="button button-primary">Connect Discord</a>
        )}
        {status.signedIn && !status.robloxUsername && (
          <a href="/api/roblox" className="button button-primary">Link Roblox account</a>
        )}
        {status.signedIn && status.verified && (
          <button type="button" onClick={retryVerification} disabled={syncing}
            className={status.eligible ? "button button-outline" : "button button-primary"}>
            {syncing ? "Verifying with Discord…" : status.roleSynced ? "Recheck Discord role" : "Retry server verification"}
          </button>
        )}
        {discordInvite && (
          <a className="button button-quiet" target="_blank" rel="noopener noreferrer" href={discordInvite}>
            Join the NHBA Discord <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
    </section>
  );
}
