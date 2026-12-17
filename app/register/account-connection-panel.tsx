"use client";

import { useEffect, useState } from "react";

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

const resultMessages: Record<string, string> = {
  setup: "Account linking needs its Supabase and site settings before it can start.",
  discord: "Discord sign-in did not finish. Please try again.",
  discord_identity: "We could not confirm the Discord account returned by sign-in.",
  discord_link: "That Discord account is already linked to a different NHBA player.",
  discord_save: "Discord signed in, but NHBA could not save the account link. Please try again.",
  roblox_setup: "Roblox linking still needs its app settings.",
  state_error: "The Roblox link expired or could not be confirmed. Please start again.",
  exchange_error: "Roblox could not complete the account link. Please try again.",
  exchange_invalid_client: "Roblox rejected the app credentials. Confirm the client ID and secret belong to the same Roblox app.",
  exchange_invalid_grant: "That Roblox approval expired or was already used. Start a fresh Roblox link and approve it promptly.",
  exchange_invalid_request: "Roblox rejected the token request. Check that the redirect URL in Roblox matches ROBLOX_REDIRECT_URI exactly.",
  exchange_invalid_scope: "Roblox rejected the requested permissions. Make sure the app has the openid and profile permissions enabled.",
  exchange_unauthorized_client: "Roblox has not enabled this app for the requested sign-in flow. Check the app’s OAuth settings.",
  profile_error: "We could not read the Roblox profile. Please try again.",
  discord_required: "Reconnect Discord, then link your Roblox account again.",
  link_conflict: "This NHBA account already has a different Roblox account. Contact league staff.",
  link_failed: "We could not save your link. Please try again.",
  already_linked: "That Roblox account is already linked to another NHBA player.",
  role_pending: "Accounts linked. Join the NHBA Discord and retry server verification below.",
  verified: "Roblox and Discord are linked, and your server role is active.",
};

export default function AccountConnectionPanel({
  onEligibleChange,
}: {
  onEligibleChange: (eligible: boolean) => void;
}) {
  const [status, setStatus] = useState<AccountStatus>(emptyStatus);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");

  async function refreshStatus() {
    const response = await fetch("/api/account/status", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Account status is unavailable.");
    setStatus({ ...emptyStatus, ...result });
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("account_error") ?? params.get("roblox_result");

    fetch("/api/account/status", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Account status is unavailable.");
        if (!active) return;
        setStatus({ ...emptyStatus, ...result });
        if (code && Object.hasOwn(resultMessages, code) && (code !== "verified" || result.eligible)) {
          setMessage(resultMessages[code]);
        }
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Account status is unavailable.");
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
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Discord verification could not be completed.");
      await refreshStatus();
      setMessage("Server role confirmed. You can now apply.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Discord verification could not be completed.");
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
          NHBA checks account ownership directly. Your Roblox username is filled from Roblox and cannot be claimed by typing it in. NHBA stores the linked account IDs so the bot can verify you in the server.
        </p>
      </div>

      {process.env.NEXT_PUBLIC_DISCORD_INVITE && /^https:\/\/discord\.gg\/[A-Za-z0-9-]+$/.test(process.env.NEXT_PUBLIC_DISCORD_INVITE) && (
        <a className="mb-5 inline-block font-bold underline" target="_blank" rel="noopener noreferrer" href={process.env.NEXT_PUBLIC_DISCORD_INVITE}>Join the NHBA Discord ↗</a>
      )}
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
          <p className="mt-2 font-semibold">{loading ? "Checking…" : status.eligible ? "Verified for registration" : "Verification needed"}</p>
        </div>
      </div>

      {!loading && !status.signedIn ? (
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
      {status.eligible ? <p className="mt-4 text-sm font-semibold text-green-300">Your verified Roblox account is connected to Discord and has the NHBA server role.</p> : null}
    </section>
  );
}
