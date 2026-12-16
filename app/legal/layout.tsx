import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8">
      <p className="text-sm font-semibold uppercase tracking-widest text-slate-300">NHBA / Legal Center</p>
      <nav aria-label="Legal pages" className="my-6 flex flex-wrap gap-4 text-sm">
        <Link className="underline underline-offset-4" href="/legal">Overview</Link>
        <Link className="underline underline-offset-4" href="/legal/terms">Terms of Service</Link>
        <Link className="underline underline-offset-4" href="/legal/privacy">Privacy Policy</Link>
      </nav>
      <aside className="mb-8 rounded-lg border border-amber-400/40 p-4 text-sm text-amber-200">Draft for league review. Not yet effective or approved for publication.</aside>
      <div className="space-y-6 leading-relaxed text-slate-200">{children}</div>
    </main>
  );
}
