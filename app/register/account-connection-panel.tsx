"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#101827] p-6 sm:p-8">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-red-500">Account Verification</p>
        <h2 className="mt-2 text-xl font-black">Connect Discord and Roblox</h2>
        <p className="mt-2 text-sm leading-6 text-gray-400">
          NHBA saves your account IDs and usernames when you connect, even if
          you don’t apply. The bot uses your Discord ID to verify your server role.
        </p>
        <p className="mt-2 text-sm leading-6 text-gray-400">
          You must be 13 or older and meet platform and local age requirements. If you are under 18 or below the age of majority where you live, get parent or guardian permission before connecting. Review the <Link href="/legal/terms" className="underline">Terms of Service</Link> and <Link href="/legal/privacy" className="underline">Privacy Policy</Link>. Use only your own accounts. Never share passwords or sign-in codes.
        </p>
      </div>

      {process.env.NEXT_PUBLIC_DISCORD_INVITE && /^https:\/\/discord\.gg\/[A-Za-z0-9-]+$/.test(process.env.NEXT_PUBLIC_DISCORD_INVITE) && (
        <a className="mb-5 inline-block font-bold underline" target="_blank" rel="noopener noreferrer" href={process.env.NEXT_PUBLIC_DISCORD_INVITE}>Join the NHBA Discord ↗</a>
      )}
      {unavailable ? (
        <p role="alert">We couldn’t check your linked accounts. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button></p>
      ) : (
      <div className="grid gap-3 wrap-anywhere sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-[#080d18] p-4">
          <p className="text-xs uppercase tracking-wide text-gray-500">Discord</p>
          <p className="mt-2 font-semibold">{loading ? "Checking…" : status.discordUsername ?? "Not connected"}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080d18] p-4">
          <p className="text-xs uppercase tracking-wide text-gray-500">Roblox</p>
          <p className="mt-2 font-semibold">{loading ? "Checking…" : status.robloxUsername ?? "Not connected"}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080d18] p-4">
          <p className="text-xs uppercase tracking-wide text-gray-500">NHBA server</p>
          <p className="mt-2 font-semibold">{loading ? "Checking…" : status.eligible ? "Verification recorded" : "Verification needed"}</p>
        </div>
      </div>
      )}

      {!loading && !unavailable && !status.signedIn ? (
        <a href="/api/auth/discord" className="mt-5 inline-flex rounded-lg bg-[#5865F2] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#4752c4]">
          Connect Discord
        </a>
      ) : null}

      {!loading && status.signedIn && !status.robloxUsername ? (
        <a href="/api/roblox" className="mt-5 inline-flex rounded-lg bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-500">
          Link Roblox Account
        </a>
      ) : null}

      {!loading && status.signedIn && status.verified ? (
        <button type="button" onClick={retryVerification} disabled={syncing} className="mt-5 rounded-lg border border-white/15 px-5 py-3 text-sm font-bold transition hover:bg-white/10 disabled:opacity-60">
          {syncing ? "Verifying with Discord…" : status.roleSynced ? "Recheck Discord role" : "Retry Discord Server Verification"}
        </button>
      ) : null}

      {message ? <p role="status" className="mt-4 text-sm leading-6 text-gray-300">{message}</p> : null}
      {status.eligible ? <p className="mt-4 text-sm font-semibold text-green-300">Your accounts are linked. NHBA checks your current Discord role when you apply.</p> : null}
    </section>
  );
}
