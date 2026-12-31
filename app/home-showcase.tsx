"use client";

import Link from "next/link";
import { useState } from "react";
import { SchoolError, SchoolLoading } from "./schools/school-states";
import { divisions, locationOf, matchesField, regions, type useSchools } from "./schools/use-schools";
import Icon from "./icon-symbol";

export default function HomeShowcase({ directory }: { directory: ReturnType<typeof useSchools> }) {
  const { schools, status, retry } = directory;
  const [region, setRegion] = useState("All regions");
  const [division, setDivision] = useState("All divisions");
  const [index, setIndex] = useState(0);
  const matches = schools.filter(school => matchesField(school, region, division));
  const school = matches[index];

  function move(step: number) {
    if (matches.length > 1) setIndex(current => (current + step + matches.length) % matches.length);
  }

  if (status === "loading") return <SchoolLoading />;
  if (status === "error") return <SchoolError retry={retry} />;

  return (
    <div className="school-showcase">
      <div className="showcase-toolbar">
        <div className="region-switch" role="group" aria-label="Filter schools by region">
          {["All regions", ...regions].map(option => (
            <button key={option} type="button" aria-pressed={region === option}
              onClick={() => { setRegion(option); setIndex(0); }}>
              {option}
              <span>{schools.filter(s => matchesField(s, option, division)).length}</span>
            </button>
          ))}
        </div>
        <select aria-label="Filter schools by division" value={division}
          onChange={e => { setDivision(e.target.value); setIndex(0); }}>
          {divisions.map(option => <option key={option}>{option}</option>)}
        </select>
      </div>
      {!school ? (
        <div className="showcase-empty" role="status">
          <h3>No schools in this view.</h3>
          <p>Try another region or division.</p>
        </div>
      ) : (
        <div className="school-carousel" role="region" aria-roledescription="carousel" aria-label="NHBA schools">
          <Link className="school-feature" prefetch={false} href={"/schools/" + school.slug}>
            <div className="school-feature-emblem" aria-hidden="true">{school.name[0]}</div>
            <div>
              <span className="eyebrow">{school.region} · {school.division}</span>
              <h3>{school.name}</h3>
              <p>{locationOf(school)}</p>
              <span className="text-link">View school <Icon name="arrow" size={17} /></span>
            </div>
          </Link>
          <div className="school-carousel-controls">
            <span aria-live="polite" aria-atomic="true">
              <span className="sr-only">{school.name}, school </span>{index + 1} / {matches.length}
            </span>
            <button type="button" onClick={() => move(-1)} disabled={matches.length < 2} aria-label="Previous school">
              <Icon name="arrow" />
            </button>
            <button type="button" onClick={() => move(1)} disabled={matches.length < 2} aria-label="Next school">
              <Icon name="arrow" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
