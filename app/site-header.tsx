"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const navigationGroups = [
  {
    id: "league",
    label: "The league",
    links: [
      { label: "Rankings", href: "/rankings", detail: "National and regional" },
      { label: "Schools", href: "/schools", detail: "Meet the league" },
      { label: "Players", href: "/players", detail: "Profiles and registration" },
      { label: "Statistics", href: "/statistics", detail: "Official numbers" },
      { label: "Film room", href: "/#film-room", detail: "Trailers, highlights and mixtapes" },
    ],
  },
  {
    id: "competition",
    label: "Competition",
    links: [
      { label: "Schedule & scores", href: "/schedule", detail: "Games and results" },
      { label: "Championships", href: "/championships", detail: "The road to nationals" },
      { label: "Awards", href: "/awards", detail: "League recognition" },
    ],
  },
  {
    id: "portals",
    label: "Portals",
    links: [
      { label: "Player portal", href: "/portal", detail: "Your NHBA account" },
      { label: "Coach portal", href: "/coach/login", detail: "Team management" },
      { label: "Staff portal", href: "/staff/login", detail: "League operations" },
    ],
  },
];

export default function SiteHeader() {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLDetailsElement>(null);

  function closeMobile() {
    if (mobileNavRef.current?.open) mobileNavRef.current.open = false;
  }

  useEffect(() => {
    function closeOutside(event: Event) {
      if (!(event.target instanceof Node)) return;
      if (!desktopNavRef.current?.contains(event.target)) setOpenMenu(null);
      if (!mobileNavRef.current?.contains(event.target)) closeMobile();
    }

    function closeBoth() {
      setOpenMenu(null);
      closeMobile();
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (mobileNavRef.current?.open) {
        closeMobile();
        mobileNavRef.current.querySelector("summary")?.focus();
      } else if (openMenu) {
        setOpenMenu(null);
        document.getElementById(`nav-trigger-${openMenu}`)?.focus();
      }
    }

    const mobile = window.matchMedia("(max-width: 850px)");
    mobile.addEventListener("change", closeBoth);
    window.addEventListener("popstate", closeBoth);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      mobile.removeEventListener("change", closeBoth);
      window.removeEventListener("popstate", closeBoth);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openMenu]);

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="site-brand" href="/" aria-label="NHBA home, One Nation. One Game.">
          <span className="site-brand-mark" aria-hidden="true"><span>N</span></span>
          <span className="site-brand-copy">
            <strong>NHBA</strong>
            <span>One Nation. One Game.</span>
          </span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation" ref={desktopNavRef}>
          <Link className="desktop-home-link" href="/" onClick={() => setOpenMenu(null)}>Home</Link>
          {navigationGroups.map((group) => (
            <div className={`nav-dropdown${openMenu === group.id ? " is-open" : ""}`} key={group.id}>
              <button
                className="nav-dropdown-trigger"
                id={`nav-trigger-${group.id}`}
                type="button"
                aria-expanded={openMenu === group.id}
                aria-controls={`nav-menu-${group.id}`}
                onClick={() => setOpenMenu((current) => current === group.id ? null : group.id)}
              >
                {group.label}<span className="nav-chevron" aria-hidden="true" />
              </button>
              <div
                className="nav-dropdown-panel"
                id={`nav-menu-${group.id}`}
                aria-hidden={openMenu !== group.id}
                inert={openMenu !== group.id}
              >
                <span className="dropdown-eyebrow">Explore NHBA</span>
                {group.links.map((link) => (
                  <Link href={link.href} key={link.href} onClick={() => setOpenMenu(null)}>
                    <span>{link.label}</span>
                    <small>{link.detail}</small>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="site-header-actions">
          <Link className="header-register-link" href="/register">
            <span>Get involved</span><span aria-hidden="true">↗</span>
          </Link>
          <details className="mobile-nav" ref={mobileNavRef}>
            <summary aria-label="Navigation menu">
              <span className="mobile-nav-word">Menu</span>
              <span className="mobile-nav-icon" aria-hidden="true"><i /><i /></span>
            </summary>
            <nav className="mobile-nav-panel" aria-label="Main navigation">
              <Link className="mobile-home-link" href="/" onClick={closeMobile}>Home</Link>
              {navigationGroups.map((group) => (
                <div className="mobile-nav-group" key={group.label}>
                  <span>{group.label}</span>
                  {group.links.map((link) => (
                    <Link href={link.href} key={link.href} onClick={closeMobile}>{link.label}<span aria-hidden="true">↗</span></Link>
                  ))}
                </div>
              ))}
              <Link className="mobile-register-link" href="/register" onClick={closeMobile}>Player registration <span aria-hidden="true">↗</span></Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
