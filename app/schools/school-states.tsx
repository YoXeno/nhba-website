import "./school-states.css";

export function SchoolLoading({ count = 1 }: { count?: number }) {
  return (
    <div className="school-loading" role="status">
      <span className="sr-only">Loading schools…</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="school-skeleton" aria-hidden="true">
          <span /><span /><span /><span />
        </div>
      ))}
    </div>
  );
}

export function SchoolError({ retry }: { retry: () => void }) {
  return (
    <div className="showcase-empty" role="alert">
      <span className="showcase-empty-mark" aria-hidden="true">!</span>
      <strong className="mt-3 text-lg">School directory unavailable</strong>
      <p>We couldn’t load the schools. Check your connection and try again.</p>
      <button className="text-link-button" type="button" onClick={retry}>
        Retry directory <span aria-hidden="true">↻</span>
      </button>
    </div>
  );
}
