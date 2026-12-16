import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import court from "../public/nhba-court-hero.png";
import "./league.css";

type LeaguePageProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  back?: { href: string; label: string };
};

export function LeaguePage({
  eyebrow, title, description, children, back = { href: "/", label: "Home" },
}: LeaguePageProps) {
  return (
    <main className="league-page">
      <header className="league-banner">
        <Image src={court} placeholder="blur" alt="" fill sizes="100vw" loading="eager" />
        <div className="page-container">
          <div className="league-kicker">
            <Link href={back.href}><span aria-hidden="true">← </span>{back.label}</Link>
            <span className="eyebrow">{eyebrow}</span>
          </div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </header>
      <div className="page-container league-content">{children}</div>
    </main>
  );
}

type ChoiceProps = {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
};

export function ChoiceGroup({ label, options, value, onChange }: ChoiceProps) {
  return (
    <div className="league-choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  );
}

export function FieldSelect({ label, options, value, onChange }: ChoiceProps) {
  return (
    <label className="league-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

export function EmptyPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="league-empty" role="status">
      <svg width="40" height="40" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="24" cy="24" r="20" />
        <path d="M4 24h40M24 4v40M10 10c10 8 10 20 0 28M38 10c-10 8-10 20 0 28" />
      </svg>
      <strong>{title}</strong>
      <div className="league-copy">{children}</div>
    </div>
  );
}
