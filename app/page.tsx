import Image from "next/image";
import Link from "next/link";
import HomeLeague from "./home-league";

const leagueFacts = [
  { value: "32", label: "Founding schools" },
  { value: "04", label: "National regions" },
  { value: "02", label: "Competing divisions" },
  { value: "01", label: "National stage" },
];

const mediaShelves = [
  {
    number: "01",
    title: "League trailers",
    description: "The season film room will open when NHBA releases its first trailer.",
    tag: "TRAILERS",
  },
  {
    number: "02",
    title: "Game highlights",
    description: "Verified game clips will be collected here as the season gets underway.",
    tag: "HIGHLIGHTS",
  },
  {
    number: "03",
    title: "Player mixtapes",
    description: "A place for the plays, personalities, and players shaping the league.",
    tag: "PLAYER FILM",
  },
];

export default function Home() {
  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="hero-title">
        <Image
          src="/nhba-court-hero.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="home-hero-image"
        />
        <div className="home-hero-shade" aria-hidden="true" />
        <div className="home-hero-lines" aria-hidden="true" />

        <div className="page-container home-hero-inner">
          <div className="home-hero-copy">
            <p className="eyebrow hero-eyebrow">
              <span className="eyebrow-mark" aria-hidden="true" />
              The National High School Basketball Association
            </p>
            <h1 id="hero-title" className="home-hero-title">
              <span className="hero-title-line">YOUR SCHOOL.</span>
              <span className="hero-title-line hero-title-accent">YOUR STAGE.</span>
            </h1>
            <p className="home-hero-description">
              A national home for competitive high school basketball on Roblox.
              Bring your school, find your region, and play for something bigger.
            </p>
            <div className="home-hero-actions">
              <Link className="button button-primary" href="/schools">
                Explore the schools <span aria-hidden="true">↗</span>
              </Link>
              <Link className="button button-quiet" href="#league-center">
                Follow the league <span aria-hidden="true">↓</span>
              </Link>
            </div>
            <div className="hero-motto">
              <span className="hero-motto-rule" aria-hidden="true" />
              <span>One Nation. One Game.</span>
            </div>
          </div>

          <div className="hero-stamp" aria-label="NHBA, one nation, one game">
            <span className="hero-stamp-top">NATIONAL</span>
            <span className="hero-stamp-name">NHBA</span>
            <span className="hero-stamp-rule" aria-hidden="true" />
            <span className="hero-stamp-bottom">ONE NATION · ONE GAME</span>
          </div>

          <div className="hero-side-label" aria-hidden="true">
            THE NEXT POSSESSION STARTS HERE
          </div>
        </div>

        <a className="hero-scroll-cue" href="#league-center">
          <span aria-hidden="true" />
          Scroll to explore
        </a>
      </section>

      <section className="league-facts" aria-label="NHBA at a glance">
        <div className="page-container league-facts-inner">
          {leagueFacts.map((fact, index) => (
            <div className="league-fact" key={fact.label}>
              <span className="league-fact-index">0{index + 1}</span>
              <span className="league-fact-value">{fact.value}</span>
              <span className="league-fact-label">{fact.label}</span>
            </div>
          ))}
        </div>
      </section>

      <HomeLeague />

      <section className="section-block media-section" aria-labelledby="media-title">
        <div className="page-container">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">Beyond the final buzzer</p>
              <h2 className="section-title" id="media-title">The NHBA film room</h2>
              <p className="section-intro">The people, plays, and moments that make this league.</p>
            </div>
            <span className="media-note">A new season of stories is ahead</span>
          </div>

          <div className="media-grid">
            {mediaShelves.map((item) => (
              <article className="media-card" key={item.number}>
                <div className="media-art" aria-hidden="true">
                  <span className="media-art-wordmark">NHBA</span>
                  <span className="media-art-tag">{item.tag}</span>
                  <span className="media-art-number">{item.number}</span>
                  <span className="media-art-orbit" />
                </div>
                <div className="media-card-copy">
                  <span className="media-card-index">{item.number} / MEDIA</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <span className="media-empty-label"><span aria-hidden="true" /> No videos published yet</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="join-section" aria-labelledby="join-title">
        <div className="page-container join-inner">
          <div>
            <p className="eyebrow">Your next move</p>
            <h2 id="join-title">Find your place in the league.</h2>
            <p>Players, coaches, and staff all have a place on the NHBA stage.</p>
          </div>
          <div className="join-actions">
            <Link className="button button-primary" href="/register">Player registration <span aria-hidden="true">↗</span></Link>
            <Link className="button button-outline" href="/portal">Open player portal <span aria-hidden="true">↗</span></Link>
            <Link className="join-staff-link" href="/coach/login">Coach portal <span aria-hidden="true">↗</span></Link>
            <Link className="join-staff-link" href="/staff/login">Staff portal <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </section>
    </main>
  );
}
