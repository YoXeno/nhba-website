type Feature = {
  title: string;
  description: string;
  video: `/${string}`;
  poster: `/${string}`;
  captions: `/${string}.vtt`;
};

const categories = [
  { id: "trailers", label: "League trailers", detail: "First looks at the season and league announcements." },
  { id: "highlights", label: "Game highlights", detail: "Key possessions and finishes from verified games." },
  { id: "mixtapes", label: "Player mixtapes", detail: "Individual performances from across the four regions." },
] as const;

type Category = (typeof categories)[number]["id"];

// One approved feature per category. Keep unpublished categories empty.
const published: Partial<Record<Category, Feature>> = {};

export default function FilmRoom() {
  return (
    <section className="section-block media-section" id="film-room" aria-labelledby="media-title">
      <div className="page-container">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Beyond the final buzzer</p>
            <h2 className="section-title" id="media-title">The NHBA film room</h2>
            <p className="section-intro">The people, plays, and moments that make this league.</p>
          </div>
        </div>
        <div className="media-grid">
          {categories.map(({ id, label, detail }, index) => {
            const feature = published[id];
            const number = String(index + 1).padStart(2, "0");
            return (
              <article className="media-card" key={id}>
                {feature ? (
                  <video
                    className="w-full aspect-video bg-black"
                    controls playsInline preload="none"
                    src={feature.video} poster={feature.poster}
                    aria-label={feature.title}
                  >
                    <track kind="captions" srcLang="en" label="English" src={feature.captions} default />
                  </video>
                ) : (
                  <div className="media-art" aria-hidden="true">
                    <span className="media-art-wordmark">NHBA</span>
                    <span className="media-art-tag">{id.toUpperCase()}</span>
                    <span className="media-art-number">{number}</span>
                    <span className="media-art-orbit" />
                  </div>
                )}
                <div className="media-card-copy">
                  <span className="media-card-index">{number} / {feature ? label.toUpperCase() : "MEDIA"}</span>
                  <h3>{feature?.title ?? label}</h3>
                  <p>{feature?.description ?? detail}</p>
                  {feature ? (
                    <a className="text-link" href={feature.video}>Open video <span aria-hidden="true">↗</span></a>
                  ) : (
                    <span className="media-empty-label"><span aria-hidden="true" /> No videos published yet</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
