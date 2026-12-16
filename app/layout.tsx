import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import FooterLegalLinks from "./footer-legal-links";
import SiteHeader from "./site-header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NHBA | National High School Basketball Association",
  description: "One Nation. One Game. The home of competitive high school basketball on Roblox.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#080d18] text-white">
        <a className="skip-link" href="#main-content">Skip to content</a>
        <SiteHeader />
        <div className="site-main" id="main-content" tabIndex={-1}>{children}</div>
        <footer className="site-footer">
          <div className="page-container site-footer-inner">
            <div className="footer-brand">
              <span className="footer-mark" aria-hidden="true">N</span>
              <div>
                <strong>NHBA</strong>
                <span>National High School Basketball Association</span>
              </div>
            </div>
            <p className="footer-motto">One Nation. One Game.</p>
            <div className="footer-navigation">
              <nav className="footer-links" aria-label="Portals">
                <Link href="/portal">Player</Link>
                <Link href="/coach/login">Coach</Link>
                <Link href="/staff/login">Staff</Link>
              </nav>
              <FooterLegalLinks />
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
