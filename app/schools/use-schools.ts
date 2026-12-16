"use client";

import { useEffect, useState } from "react";

export const regions = ["South", "Midwest", "Northeast", "West"];
export const divisions = ["All divisions", "Division I", "Division II"];

export type School = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  region: string;
  division: string;
};

export function locationOf(school: School) {
  return [school.city, school.state].filter(Boolean).join(", ") || "Location not listed";
}

export function matchesField(school: School, region: string, division: string) {
  return (region === "All regions" || school.region === region)
    && (division === "All divisions" || school.division === division);
}

function parseSchool(value: unknown): School {
  if (!value || typeof value !== "object") throw new Error("Invalid school");
  const school = value as Partial<School>;
  const { id, name, slug, city, state } = school;
  const region = regions.find((item) => item.toLowerCase() === school.region?.trim().toLowerCase());
  const division = "Division " + school.division?.trim().toUpperCase().replace(/^DIVISION\s*/, "");
  if (
    typeof id !== "string" || !id || typeof name !== "string" || !name.trim() ||
    typeof slug !== "string" || !/^[a-z0-9_-]+$/i.test(slug) ||
    !region || !divisions.includes(division) ||
    !(city == null || typeof city === "string") || !(state == null || typeof state === "string")
  ) throw new Error("Incomplete school record");
  return { id, name, slug, city: city ?? null, state: state ?? null, region, division };
}

type Directory = {
  status: "loading" | "error" | "ready";
  schools: School[];
};

const initial: Directory = { status: "loading", schools: [] };

export function useSchools() {
  const [directory, setDirectory] = useState(initial);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/schools", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Directory unavailable");
        const data = await response.json();
        if (!Array.isArray(data?.schools)) throw new Error("Missing school directory");
        const schools: School[] = data.schools.map(parseSchool);
        if (active) setDirectory({ status: "ready", schools });
      } catch {
        if (active) setDirectory({ status: "error", schools: [] });
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void load();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function retry() {
    setDirectory(initial);
    setAttempt((current) => current + 1);
  }

  return { ...directory, retry };
}
