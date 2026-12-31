"use client";

import Image from "next/image";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useState } from "react";
import logo from "../public/nhba-logo.png";
import Icon from "./icon-symbol";

type NavItem = { href: string; label: string };

const primary = [
  { label: "Home", href: "/" },
  { label: "Schedule", href: "/schedule" },
  { label: "Rankings", href: "/rankings" },
  { label: "Schools", href: "/schools" },
  { label: "Players", href: "/players" },
  { label: "Stats", href: "/statistics" },
];
const more = [
  { label: "League center", href: "/#league-center" },
  { label: "Latest results", href: "/schedule#results" },
  { label: "Championships", href: "/championships" },
  { label: "Awards & records", href: "/awards" },
  { label: "Film room", href: "/#film-room" },
];
const portals = [
  { label: "Player portal", href: "/portal" },
  { label: "Coach portal", href: "/coach/login" },
  { label: "Staff portal", href: "/staff/login" },
];

type Menu = "More" | "Portals" | "Menu";
export default function SiteHeader() {
  const [open, setOpen] = useState<Menu | null>(null);
  const segment = useSelectedLayoutSegment();
  const current = "/" + (segment ?? "");

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      const dropdown = document.getElementById("dropdown-" + open);
      if (event.target instanceof Node && !dropdown?.contains(event.target)) setOpen(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      setOpen(null);
      document.getElementById("trigger-" + open)?.focus();
    }
    const close = () => setOpen(null);
    const mobile = window.matchMedia("(max-width: 960px)");
    mobile.addEventListener("change", close);
    window.addEventListener("popstate", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      mobile.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function links(items: NavItem[]) {
    return items.map(({ href, label }) => (
      <Link key={href} href={href} aria-current={current === href ? "page" : undefined}
        onClick={() => setOpen(null)}>{label}</Link>
    ));
  }

  function dropdown(label: Menu, items: NavItem[]) {
    const expanded = open === label;
    const mobile = label === "Menu";
    const active = items.some(item => item.href.split("/")[1] === segment && !item.href.includes("#"));
    return (
      <div className={"dropdown menu-" + label.toLowerCase()} id={"dropdown-" + label}>
        <button id={"trigger-" + label} type="button" aria-expanded={expanded}
          aria-controls={"panel-" + label} className={active ? "is-current" : ""}
          onClick={() => setOpen(expanded ? null : label)}>
          {label === "Portals" && <Icon name="user" size={17} />}
          <span className={mobile ? "sr-only" : ""}>{label}</span>
          {mobile ? <Icon name={expanded ? "close" : "menu"} size={23} /> : <Icon name="chevron" size={15} />}
        </button>
        <div className="nav-panel" id={"panel-" + label} hidden={!expanded}>
          {links(items)}
          {mobile && <>
            <div className="nav-label">Portals</div>
            {links(portals)}
          </>}
        </div>
      </div>
    );
  }

  return (
    <header className="site-header">
      <nav className="page-container header-inner" aria-label="Main navigation">
        <Link className="site-brand" href="/" aria-label="NHBA home" onClick={() => setOpen(null)}>
          <Image src={logo} width={88} alt="" loading="eager" />
        </Link>
        <div className="primary-links">
          {links(primary)}
          {dropdown("More", more)}
        </div>
        <div className="header-actions">
          {dropdown("Portals", portals)}
          <Link className="button button-primary" href="/register" onClick={() => setOpen(null)}>
            Register <Icon name="arrow" size={17} />
          </Link>
          {dropdown("Menu", [...primary, ...more])}
        </div>
      </nav>
    </header>
  );
}
