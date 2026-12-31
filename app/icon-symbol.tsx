const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  chevron: "m6 9 6 6 6-6",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M19 5 5 19",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 6 0 0 1 16 0",
  calendar: "M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  ball: "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM5 5l14 14M5 19 19 5M2 11q10 1 11 11M11 2q1 10 11 11",
  ranking: "M3 21V11h6m6 4h6v6H3ZM9 21V4h6v17",
  school: "M3 21V8l9-5 9 5v13H3Zm6 0v-6h6v6M6 11h1m10 0h1M12 8v2",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6ZM9 3v15m6-12v15",
  layers: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  trophy: "M6 4h12v4q0 8-6 8T6 8ZM6 6H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 0h10",
  film: "M2 6a2 2 0 0 1 2-2h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6Zm8 3 5 3-5 3V9Z",
  sidebar: "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16",
};

export type SymbolName = keyof typeof paths;

export default function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
