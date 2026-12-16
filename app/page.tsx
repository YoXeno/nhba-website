import Image from "next/image";
import Link from "next/link";
import court from "../public/nhba-court-hero.png";
import FilmRoom from "./film-room";
import HomeLeague from "./home-league";

const leagueFacts = [
  { value: "32", label: "Founding schools" },
  { value: "04", label: "National regions" },
  { value: "02", label: "Competing divisions" },
  { value: "01", label: "National stage" },
];

export default function Home() {
  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="hero-title">
        <Image
          src={court}
          alt=""
          fill
          preload
          placeholder="blur"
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

          <div className="hero-stamp" aria-hidden="true">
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

      <FilmRoom />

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
