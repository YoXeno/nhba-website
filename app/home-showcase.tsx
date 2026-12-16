"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type School = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  region: string;
  division: string;
};

const regions = ["South", "Midwest", "Northeast", "West"];
const divisions = ["All divisions", "I", "II"];

function normalizeDivision(value: string) {
  return value.toUpperCase().replace("DIVISION", "").trim();
}

export default function HomeShowcase() {
  const [schools, setSchools] = useState<School[]>([]);
  const [activeRegion, setActiveRegion] = useState("All regions");
  const [activeDivision, setActiveDivision] = useState("All divisions");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSchools() {
      setLoading(true);
      setError(false);

      try {
        const response = await fetch("/api/schools", {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load schools.");
        }

        const result: { schools?: School[] } = await response.json();
        setSchools(Array.isArray(result.schools) ? result.schools : []);
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadSchools();
    return () => controller.abort();
  }, [refreshKey]);

  const filteredSchools = useMemo(() => {
    return schools.filter((school) => {
      const matchesRegion =
        activeRegion === "All regions" ||
        school.region.toLowerCase() === activeRegion.toLowerCase();
      const matchesDivision =
        activeDivision === "All divisions" ||
        normalizeDivision(school.division) === activeDivision.toUpperCase();

      return matchesRegion && matchesDivision;
    });
  }, [schools, activeDivision, activeRegion]);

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
      <div className="region-tiles" aria-label="Browse by region">
        {regions.map((region, index) => {
          const count = schools.filter((school) => school.region.toLowerCase() === region.toLowerCase()).length;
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
          <p className="showcase-summary">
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
              {division === "All divisions" ? division : `Division ${division}`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="showcase-loading" aria-label="Loading schools" aria-busy="true">
          <span className="loading-orb" aria-hidden="true" />
          <span>Loading the NHBA school directory</span>
        </div>
      ) : error ? (
        <div className="showcase-empty" role="status">
          <span className="showcase-empty-mark" aria-hidden="true">!</span>
          <h3>Schools are taking a timeout.</h3>
          <p>The directory could not be reached. Try again in a moment.</p>
          <button className="text-link-button" type="button" onClick={() => setRefreshKey((key) => key + 1)}>
            Retry directory <span aria-hidden="true">↻</span>
          </button>
        </div>
      ) : !currentSchool ? (
        <div className="showcase-empty" role="status">
          <span className="showcase-empty-mark" aria-hidden="true">NH</span>
          <h3>No schools in this view yet.</h3>
          <p>Try another region or division, or browse the full school directory.</p>
          <Link className="text-link" href="/schools">Open school directory <span aria-hidden="true">↗</span></Link>
        </div>
      ) : (
        <div className="school-carousel" aria-roledescription="carousel" aria-label="NHBA schools">
          <div className="school-carousel-controls">
            <span className="carousel-position" aria-live="polite">
              <strong>{String(activeIndex + 1).padStart(2, "0")}</strong>
              <span> / {String(filteredSchools.length).padStart(2, "0")}</span>
            </span>
            <div className="carousel-buttons">
              <button type="button" onClick={() => moveSchool(-1)} disabled={filteredSchools.length < 2} aria-label="Previous school">←</button>
              <button type="button" onClick={() => moveSchool(1)} disabled={filteredSchools.length < 2} aria-label="Next school">→</button>
            </div>
          </div>
          <Link className="school-feature" href={`/schools/${currentSchool.slug}`}>
            <div className="school-feature-emblem" aria-hidden="true">
              <span>NHBA</span>
              <strong>{currentSchool.name.slice(0, 1).toUpperCase()}</strong>
              <i />
            </div>
            <div className="school-feature-copy">
              <span className="school-feature-kicker">{currentSchool.region} region <span aria-hidden="true">·</span> Division {normalizeDivision(currentSchool.division)}</span>
              <h3>{currentSchool.name}</h3>
              <p>{[currentSchool.city, currentSchool.state].filter(Boolean).join(", ") || "Location not listed"}</p>
              <span className="school-feature-link">Explore school <span aria-hidden="true">↗</span></span>
            </div>
            <span className="school-feature-arrow" aria-hidden="true">↗</span>
          </Link>
          <div className="school-carousel-progress" aria-hidden="true">
            <span style={{ width: `${((activeIndex + 1) / filteredSchools.length) * 100}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
