import Link from "next/link";

const invite = process.env.NEXT_PUBLIC_DISCORD_INVITE;
export const discordInvite = invite && /^https:\/\/discord\.gg\/[A-Za-z0-9-]+$/.test(invite)
  ? invite
  : null;

export function AccountNotice() {
  return (
    <p className="text-sm leading-6 text-[var(--muted)]">
      Read the <Link className="underline underline-offset-4" href="/legal/terms" target="_blank" rel="noopener noreferrer">
        Terms of Service<span className="sr-only"> (opens in a new tab)</span>
      </Link> and <Link className="underline underline-offset-4" href="/legal/privacy" target="_blank" rel="noopener noreferrer">
        Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
      </Link> before connecting. You must be at least 13 and meet local and platform age requirements.
      If you’re under 18 or below the age of majority where you live, review both with a parent or guardian and get their permission first.
    </p>
  );
}
