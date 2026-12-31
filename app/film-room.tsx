import Icon from "./icon-symbol";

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
          <h2 className="section-title" id="media-title">Film room</h2>
          {!Object.keys(published).length && <span className="media-empty-label">No videos published yet</span>}
        </div>
        <div className="media-grid">
          {categories.map(({ id, label, detail }) => {
            const feature = published[id];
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
                ) : <Icon name="film" size={22} />}
                <div className="media-card-copy">
                  {feature && <span className="eyebrow">{label}</span>}
                  <h3>{feature?.title ?? label}</h3>
                  <p>{feature?.description ?? detail}</p>
                  {feature && (
                    <a className="text-link" href={feature.video}>Open video <span aria-hidden="true">↗</span></a>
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
