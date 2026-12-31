"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import logo from "../public/nhba-logo.png";
import Icon from "./icon-symbol";
import "./portal.css";

type Role = "Staff" | "Coach" | "Player";
type Group = { label: string; items: readonly { id: string; label: string }[] };
type Confirm = (message: string, label?: string) => Promise<boolean>;
type Confirmation = { message: string; label: string; resolve: (confirmed: boolean) => void };
type Portal = { active: string; navigate: (id: string) => void; confirm: Confirm };
const Context = createContext<Portal | null>(null);

export function usePortal() {
  const portal = useContext(Context);
  if (!portal) throw new Error("Portal controls need a PortalShell");
  return portal;
}

export function useConfirmation() {
  return usePortal().confirm;
}

function ConfirmDialog({ request, dismiss }: { request: Confirmation; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Access and roster data are refreshed on focus. Discard any stale decision.
    function cancel() { element.close(); }
    window.addEventListener("focus", cancel);
    window.addEventListener("hashchange", cancel);
    return () => {
      window.removeEventListener("focus", cancel);
      window.removeEventListener("hashchange", cancel);
    };
  }, [request]);

  return (
    <dialog className="portal-dialog" ref={dialog} aria-labelledby="decision-title"
      aria-describedby="decision-message" onClose={event => {
        request.resolve(event.currentTarget.returnValue === "confirm");
        dismiss();
      }}>
      <h2 className="portal-title" id="decision-title">Confirm action</h2>
      <p id="decision-message">{request.message}</p>
      <form method="dialog" className="portal-actions">
        <button type="submit" className="button button-outline">Cancel</button>
        <button type="submit" className="button button-primary" value="confirm">
          {request.label}
        </button>
      </form>
    </dialog>
  );
}

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => {
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
}
const getHash = () => window.location.hash.slice(1);
const initialHash = () => "";

function Category({ group, active, current }: { group: Group; active: string; current: boolean }) {
  const [expanded, setExpanded] = useState(current);
  return (
    <div className="portal-category">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {group.label}<Icon name="chevron" size={16} />
      </button>
      <ul hidden={!expanded}>
        {group.items.map(item => (
          <li key={item.id}>
            <a href={"#" + item.id} aria-current={item.id === active ? "location" : undefined}>{item.label}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

type PortalProps = {
  role: Role;
  title: string;
  groups: readonly Group[];
  actions?: ReactNode;
  children: ReactNode;
};

export function PortalShell({ role, title, groups, actions, children }: PortalProps) {
  const [menu, setMenu] = useState(false);
  const [request, setRequest] = useState<Confirmation | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const banner = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const hash = useSyncExternalStore(subscribe, getHash, initialHash);
  const items = groups.flatMap(group => group.items);
  const selected = items.find(item => item.id === hash) ?? items[0];
  const active = selected.id;

  function navigate(id: string) {
    if (!items.some(item => item.id === id)) return;
    window.location.hash = id;
    setMenu(false);
    requestAnimationFrame(() => {
      content.current?.focus({ preventScroll: true });
      banner.current?.scrollIntoView({ block: "start" });
    });
  }

  function confirm(message: string, label = "Confirm") {
    return new Promise<boolean>(resolve => setRequest({ message, label, resolve }));
  }

  return (
    <Context.Provider value={{ active, navigate, confirm }}>
      <main className="portal-shell page-container" onClickCapture={event => {
        if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const link = event.target instanceof Element && event.target.closest("a");
        const href = link ? link.getAttribute("href") : "";
        if (href?.startsWith("#") && items.some(item => item.id === href.slice(1))) {
          event.preventDefault();
          navigate(href.slice(1));
        }
      }}>
        <header className="portal-banner" ref={banner}>
          <div>
            <p className="eyebrow">{role} portal</p>
            <h1 className={role === "Player" ? "portal-username" : undefined}>{title}</h1>
          </div>
          {actions && <div className="portal-actions">{actions}</div>}
        </header>
        <aside className="portal-aside" onKeyDown={event => {
          if (event.key === "Escape" && menu) {
            setMenu(false);
            toggle.current?.focus();
          }
        }}>
          <button type="button" ref={toggle} aria-expanded={menu} aria-controls="portal-nav"
            className="portal-toggle" onClick={() => setMenu(!menu)}>
            <Icon name="sidebar" />{selected.label}<Icon name={menu ? "close" : "chevron"} size={17} />
          </button>
          <nav id="portal-nav" aria-label={role + " portal"} className={menu ? "is-open" : ""}>
            {groups.map(group => {
              const current = group.items.some(item => item.id === active);
              return <Category key={group.label + (current ? active : "")} group={group} current={current} active={active} />;
            })}
          </nav>
        </aside>
        <div className="portal-content" ref={content} role="region" aria-label={selected.label} tabIndex={-1}>
          <span role="status" className="sr-only">{selected.label}</span>
          {children}
        </div>
        {request && <ConfirmDialog request={request} dismiss={() => setRequest(null)} />}
      </main>
    </Context.Provider>
  );
}

export function PortalSection({ id, children }: { id: string; children: ReactNode }) {
  const { active } = usePortal();
  return <div className="portal-section" hidden={active !== id}>{children}</div>;
}

export function PortalGate({ role, title, children }: Pick<PortalProps, "role" | "title" | "children">) {
  return (
    <main className="portal-gate page-container">
      <Image src={logo} sizes="(max-width: 760px) 200px, 470px" alt="" />
      <div className="portal-gate-copy">
        <p className="eyebrow">{role} portal</p>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
