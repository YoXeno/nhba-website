"use client";

import Link from "next/link";

function scrollToPolicy() {
  // A client transition can retain the footer's scroll position and hide the policy heading.
  window.scrollTo({ top: 0, behavior: "instant" });
}

export default function FooterLegalLinks() {
  return (
    <nav className="footer-links" aria-label="Legal information">
      <Link href="/legal" onNavigate={scrollToPolicy}>Legal Center</Link>
      <Link href="/legal/terms" onNavigate={scrollToPolicy}>Terms of Service</Link>
      <Link href="/legal/privacy" onNavigate={scrollToPolicy}>Privacy Policy</Link>
    </nav>
  );
}
