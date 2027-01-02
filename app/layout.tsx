import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import localFont from "next/font/local";
import { Suspense } from "react";
import logo from "../public/nhba-logo.png";
import FooterLegalLinks from "./footer-legal-links";
import SiteHeader from "./site-header";
import "./globals.css";

const geist = localFont({
  src: "../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-geist-sans",
});

const anton = localFont({
  src: "../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-anton",
});

export const metadata: Metadata = {
  title: "NHBA | National High School Basketball Association",
  description: "One Nation. One Game. The home of competitive high school basketball on Roblox.",
  icons: { icon: "/nhba-logo.png", apple: "/nhba-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={[geist.variable, anton.variable, "h-full antialiased"].join(" ")}>
      <body className="min-h-full flex flex-col">
        <a className="skip-link" href="#main-content">Skip to content</a>
        <Suspense fallback={<div className="site-header" />}><SiteHeader /></Suspense>
        <div className="site-main" id="main-content" tabIndex={-1}>{children}</div>
        <footer className="site-footer">
          <div className="page-container site-footer-inner">
            <Link className="footer-brand" href="/">
              <Image src={logo} alt="NHBA home" width={74} />
              <span>National High School<br />Basketball Association</span>
            </Link>
            <div className="footer-navigation">
              <nav className="footer-links" aria-label="Portals">
                <Link href="/portal">Player portal</Link>
                <Link href="/coach/login">Coach portal</Link>
                <Link href="/staff/login">Staff portal</Link>
                <Link href="/support">Support</Link>
              </nav>
              <FooterLegalLinks />
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
