import Image from "next/image";
import Link from "next/link";
import logo from "../public/nhba-logo.png";
import FilmRoom from "./film-room";
import HomeLeague from "./home-league";
import Icon from "./icon-symbol";
import "./home.css";

const leagueFacts = [
  { icon: "school", value: "32", label: "Founding schools", href: "/schools" },
  { icon: "map", value: "4", label: "Regions", href: "#schools" },
  { icon: "layers", value: "2", label: "Divisions", href: "/rankings" },
  { icon: "trophy", value: "2", label: "National titles", href: "/championships" },
] as const;

export default function Home() {
  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="hero-title">
        <div className="page-container home-hero-inner">
          <Image className="hero-watermark" src={logo} alt="" preload sizes="(max-width: 640px) 460px, (max-width: 1400px) 58vw, 820px" />
          <div className="hero-copy">
            <p className="eyebrow hero-eyebrow">National High School Basketball Association</p>
            <h1 id="hero-title"><span>One Nation.</span> <span>One Game.</span></h1>
            <p className="hero-description">
              <span className="block">Competitive high school basketball on Roblox.</span>
              Represent your school and compete for a national title.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary" href="/schools">
                Explore schools <Icon name="arrow" size={19} />
              </Link>
              <Link className="button button-outline" href="/schedule">
                <Icon name="calendar" size={18} /> View schedule
              </Link>
            </div>
          </div>
        </div>
      </section>

      <nav className="league-facts" aria-label="NHBA at a glance">
        <div className="page-container league-facts-inner">
          {leagueFacts.map(fact => (
            <Link key={fact.label} href={fact.href}>
              <Icon name={fact.icon} size={32} />
              <strong>{fact.value}</strong>
              <span>{fact.label}</span>
            </Link>
          ))}
        </div>
      </nav>

      <HomeLeague />
      <FilmRoom />

      <section className="join-section" aria-labelledby="join-title">
        <div className="page-container join-inner">
          <h2 className="section-title" id="join-title">Ready to play?</h2>
          <Link className="button button-primary" href="/register">Player registration <Icon name="arrow" size={18} /></Link>
          <Link className="button button-outline" href="/portal">Player portal</Link>
        </div>
      </section>
    </main>
  );
}
