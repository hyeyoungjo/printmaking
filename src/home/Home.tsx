import Brayer from "../Brayer";
import Support from "../Support";

const SAMPLE = `${import.meta.env.BASE_URL}samples/haru-and-me.jpg`;
import { useState } from "react";
import { OpenFile, RecentList, useRecent } from "../projects/Recent";

export default function Home() {
  const { items, refresh } = useRecent();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="home">
      <header className="home-head">
        <h1>
          <svg className="ink" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
            <filter id="rough" x="-5%" y="-20%" width="110%" height="140%">
              <feTurbulence type="fractalNoise" baseFrequency="0.012 0.09" numOctaves="3" seed="4" />
              <feDisplacementMap in="SourceGraphic" scale="22" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <path d="M14 18H586V102H14Z" fill="#123e6b" filter="url(#rough)" />
          </svg>
          <span>Printmaking</span>
          <Brayer size={132} className="roller" />
        </h1>
        <p>Small tools for getting photos onto screens, plates and paper. Everything runs in your browser; your photos never leave your computer.</p>
      </header>

      <a className="tool" href="#/film">
        <div className="tool-art" aria-hidden="true">
          <figure><span><img src={SAMPLE} alt="" /></span><figcaption>Photo</figcaption></figure>
          <figure className="film"><span><img src={SAMPLE} alt="" /></span><figcaption>Film</figcaption></figure>
          <figure className="print"><span><img src={SAMPLE} alt="" /></span><figcaption>Print</figcaption></figure>
        </div>
        <div className="tool-text">
          <h2>Photo to film</h2>
          <p>Turn photos into film for cyanotype and screen printing. Adjust levels, cut out the subject, build a collage, and preview the print in Prussian blue or ink.</p>
          <span className="btn primary">Start new</span>
        </div>
      </a>

      <section className="home-recent">
        <div className="home-recent-head">
          <h2>Your work</h2>
          <OpenFile className="btn small" onError={setError} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {items && (items.length
          ? <RecentList items={items} onChange={refresh} />
          : <p className="hint">What you make is saved here, in this browser.</p>)}
      </section>

      {items?.length === 0 && <section className="planned">
        <h2>Next on the bench</h2>
        <ul>
          <li><b>Relief print sketch</b> Simplify a photo into carving shapes for woodcut and linocut, mirrored for the block.</li>
          <li><b>Color separations</b> Split a photo into one film per ink, with registration marks.</li>
        </ul>
      </section>}

      <footer className="home-foot">
        <Support up />
        Made by <a href="https://hyeyoungjo.com">Hye-Young Jo</a>. Open source on <a href="https://github.com/hyeyoungjo/printmaking">GitHub</a>.
      </footer>
    </div>
  );
}
