"use client";

import Link from "next/link";
import { useState } from "react";
import { ChoiceGroup, EmptyPanel, FieldSelect } from "../league-ui";
import { SchoolError, SchoolLoading } from "./school-states";
import { divisions, locationOf, matchesField, regions, useSchools, type School } from "./use-schools";
import "./school-browser.css";

function SchoolLink({ school, compact }: { school: School; compact: boolean }) {
  return (
    <Link className="school-entry" href={`/schools/${school.slug}`} prefetch={false}>
      <span className="school-letter" aria-hidden="true">{school.name[0]}</span>
      <div className="school-identity">
        <strong>{school.name}</strong>
        <span>{locationOf(school)}</span>
      </div>
      <div className="school-group">
        <span>{school.region}</span>
        <span>{school.division}</span>
      </div>
      {compact && <span className="school-unranked">Unranked</span>}
      <span className="school-go" aria-hidden="true">↗</span>
    </Link>
  );
}

export default function SchoolBrowser({ rankings = false }: { rankings?: boolean }) {
  const { status, schools, retry } = useSchools();
  const [scope, setScope] = useState("National");
  const [region, setRegion] = useState("All regions");
  const [division, setDivision] = useState("All divisions");
  const [query, setQuery] = useState("");
  const regional = !rankings || scope === "Regional";
  const filterRegion = regional ? region : "All regions";
  const search = query.trim().toLowerCase();
  const filtered = schools.filter((school) =>
    matchesField(school, filterRegion, division) &&
    [school.name, school.city, school.state].some((value) => value?.toLowerCase().includes(search))
  );

  function reset() {
    setQuery("");
    setRegion("All regions");
    setDivision("All divisions");
    setScope("National");
  }

  return (
    <section aria-label={rankings ? "Schools awaiting rankings" : "School directory"}>
      <div className="league-controls">
        {rankings && (
          <ChoiceGroup label="Ranking scope" options={["National", "Regional"]} value={scope} onChange={setScope} />
        )}
        <label className="league-field school-search">
          <span>Search schools</span>
          <input type="search" placeholder="School, city or state" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {regional && <FieldSelect label="Region" options={["All regions", ...regions]} value={region} onChange={setRegion} />}
        <FieldSelect label="Division" options={divisions} value={division} onChange={setDivision} />
      </div>
      <div className="school-results">
        <p role="status">
          {status === "ready" && <><b>{filtered.length}</b> of {schools.length} schools{rankings && " · Listed alphabetically"}</>}
        </p>
        <button type="button" onClick={reset}>Reset filters</button>
      </div>
      {status === "loading" ? (
        <SchoolLoading count={rankings ? 1 : 8} />
      ) : status === "error" ? (
        <SchoolError retry={retry} />
      ) : schools.length === 0 ? (
        <EmptyPanel title="No active schools listed">Check back when the league publishes its directory.</EmptyPanel>
      ) : filtered.length === 0 ? (
        <EmptyPanel title="No schools match these filters">
          Try a different name, region or division.
        </EmptyPanel>
      ) : (
        <ul className={rankings ? "school-list" : "school-grid"}>
          {filtered.map((school) => (
            <li key={school.id}><SchoolLink school={school} compact={rankings} /></li>
          ))}
        </ul>
      )}
    </section>
  );
}
