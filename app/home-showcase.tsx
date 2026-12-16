"use client";

import Link from "next/link";
import { useState } from "react";
import { SchoolError, SchoolLoading } from "./schools/school-states";
import { divisions, locationOf, matchesField, regions, type useSchools } from "./schools/use-schools";

export default function HomeShowcase({ directory }: { directory: ReturnType<typeof useSchools> }) {
  const { schools, status, retry } = directory;
  const loading = status === "loading";
  const error = status === "error";
  const [activeRegion, setActiveRegion] = useState("All regions");
  const [activeDivision, setActiveDivision] = useState("All divisions");
  const [activeIndex, setActiveIndex] = useState(0);
  const filteredSchools = schools.filter((school) => matchesField(school, activeRegion, activeDivision));
  const currentSchool = filteredSchools[activeIndex];

  function moveSchool(direction: number) {
    if (filteredSchools.length < 2) return;
    setActiveIndex((current) => (current + direction + filteredSchools.length) % filteredSchools.length);
  }

  function selectRegion(region: string) {
    setActiveRegion(region);
    setActiveIndex(0);
  }

  function selectDivision(division: string) {
    setActiveDivision(division);
    setActiveIndex(0);
  }

  return (
    <div className="school-showcase">
      <div className="region-tiles" role="group" aria-label="Browse by region">
        {regions.map((region, index) => {
          const count = schools.filter((school) => school.region === region).length;
          const selected = activeRegion === region;

          return (
            <button
              className={`region-tile${selected ? " is-selected" : ""}`}
              type="button"
              key={region}
              aria-pressed={selected}
              onClick={() => selectRegion(selected ? "All regions" : region)}
            >
              <span className="region-tile-topline"><span>REGION 0{index + 1}</span><span aria-hidden="true">↗</span></span>
              <span className="region-tile-name">{region}</span>
              <span className="region-tile-count">
                {loading ? "Loading schools" : error ? "Directory unavailable" : `${count} ${count === 1 ? "school" : "schools"}`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="showcase-toolbar">
        <div>
          <p className="eyebrow">School showcase</p>
          <p className="showcase-summary" role="status">
            {loading
              ? "Loading the active school directory…"
              : error
                ? "We could not load the school directory."
                : `${filteredSchools.length} ${filteredSchools.length === 1 ? "school" : "schools"} in this view`}
          </p>
        </div>
        <div className="division-switch" role="group" aria-label="Filter schools by division">
          {divisions.map((division) => (
            <button
              key={division}
              type="button"
              aria-pressed={activeDivision === division}
              className={activeDivision === division ? "is-active" : ""}
              onClick={() => selectDivision(division)}
            >
              {division}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SchoolLoading />
      ) : error ? (
        <SchoolError retry={retry} />
      ) : !currentSchool ? (
        <div className="showcase-empty" role="status">
          <span className="showcase-empty-mark" aria-hidden="true">NH</span>
          <h3>No schools in this view yet.</h3>
          <p>Try another region or division, or browse the full school directory.</p>
          <Link className="text-link" href="/schools">Open school directory <span aria-hidden="true">↗</span></Link>
        </div>
      ) : (
        <div className="school-carousel" role="region" aria-roledescription="carousel" aria-label="NHBA schools">
          <div className="school-carousel-controls">
            <span className="carousel-position" aria-live="polite" aria-atomic="true">
              <span className="sr-only">{currentSchool.name}, school </span>
              <strong>{String(activeIndex + 1).padStart(2, "0")}</strong>
              <span> / {String(filteredSchools.length).padStart(2, "0")}</span>
            </span>
            <div className="carousel-buttons">
              <button type="button" onClick={() => moveSchool(-1)} disabled={filteredSchools.length < 2} aria-label="Previous school">←</button>
              <button type="button" onClick={() => moveSchool(1)} disabled={filteredSchools.length < 2} aria-label="Next school">→</button>
            </div>
          </div>
          <Link className="school-feature" prefetch={false} href={`/schools/${currentSchool.slug}`}>
            <div className="school-feature-emblem" aria-hidden="true">
              <span>NHBA</span>
              <strong>{currentSchool.name.slice(0, 1).toUpperCase()}</strong>
              <i />
            </div>
            <div className="school-feature-copy">
              <span className="school-feature-kicker">{currentSchool.region} region <span aria-hidden="true">·</span> {currentSchool.division}</span>
              <h3>{currentSchool.name}</h3>
              <p>{locationOf(currentSchool)}</p>
              <span className="school-feature-link">Explore school <span aria-hidden="true">↗</span></span>
            </div>
            <span className="school-feature-arrow" aria-hidden="true">↗</span>
          </Link>
          <div className="school-carousel-progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${(activeIndex + 1) / filteredSchools.length})` }} />
          </div>
        </div>
      )}
    </div>
  );
}
