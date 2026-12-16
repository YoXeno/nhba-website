"use client";

import Link from "next/link";

function showDraftNotice() {
  // A client transition can retain the footer's scroll position and hide the notice.
  window.scrollTo({ top: 0, behavior: "instant" });
}

export default function FooterLegalLinks() {
  return (
    <nav className="footer-links" aria-label="Legal information">
      <Link href="/legal" onNavigate={showDraftNotice}>Legal Center</Link>
      <Link href="/legal/terms" onNavigate={showDraftNotice}>Terms of Service</Link>
      <Link href="/legal/privacy" onNavigate={showDraftNotice}>Privacy Policy</Link>
    </nav>
  );
}
