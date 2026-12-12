import { Fragment, useState } from "react";
import Brayer from "./Brayer";
import { useEscape } from "./useEscape";
import { openProject } from "./projects/Recent";
import { fromFile, saveProject } from "./projects/store";

const SAMPLES = `${import.meta.env.BASE_URL}samples/`;
const INK = "#123e6b"; // the title, and the roller that lays it down
// The two ways through: a cyanotype needs a negative, a screen print needs a positive.
const PATHS = [
  [["negative", "Negative film"], ["print-cyanotype", "Cyanotype", "A blue print made with sunlight"]],
  [["positive", "Positive film"], ["print-screen", "Screen print", "Ink pushed through a mesh"]],
];
const Arrow = () => <svg className="arrow" viewBox="0 0 44 20" aria-hidden="true"><path d="M2 11C13 8 25 9 40 10M32 3C35 6 38 8 41 10C38 12 35 14 33 17" /></svg>;
const Step = ({ file, name, what }: { file: string; name: string; what?: string }) => (
  <figure className={file}><img src={`${SAMPLES}${file}.jpg`} alt="" /><figcaption>{name}{what && <small>{what}</small>}</figcaption></figure>
);

/** Opens the artwork below as a project of one's own, every layer still editable. */
export async function openExample() {
  const p = await fromFile(await (await fetch(`${SAMPLES}example.printmaking`)).blob());
  await saveProject(p);
  openProject(p.id);
}

export default function About({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState(false);
  useEscape(onClose);

  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog about" role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={(e) => e.stopPropagation()}>
        <button className="icon about-close" aria-label="Close" onClick={onClose}>×</button>
        <h1 id="about-title">
          <svg className="ink" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
            <filter id="rough" x="-5%" y="-20%" width="110%" height="140%">
              <feTurbulence type="fractalNoise" baseFrequency="0.012 0.09" numOctaves="3" seed="4" />
              <feDisplacementMap in="SourceGraphic" scale="22" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <path d="M14 18H586V102H14Z" fill={INK} filter="url(#rough)" />
          </svg>
          <span>Printmaking</span>
          <Brayer size={84} className="roller" ink={INK} />
        </h1>
        <p>An image editor for printmaking. Build an image from photos, patterns and drawings, print it on transparency film, and use that film to make a cyanotype or a screen print.</p>

        <div className="paths">
          <div className="path start">
            <Step file="haru-and-me" name="Photo" />
            <Arrow />
            <Step file="design" name="Design" what="Optional: cut out, add patterns and drawings" />
          </div>
          {PATHS.map((path) => (
            <div className="path" key={path[0][0]}>
              {path.map(([file, name, what]) => <Fragment key={file}><Arrow /><Step file={file} name={name} what={what} /></Fragment>)}
            </div>
          ))}
        </div>

        <div className="about-foot">
          <button className="btn primary" onClick={() => openExample().then(onClose, () => setError(true))}>Open this example</button>
          <button className="btn" onClick={onClose}>Start my own</button>
          {error && <span className="error" role="alert">Couldn't open it. Check your connection.</span>}
          <small>Your images stay in your browser. Nothing is uploaded.</small>
        </div>
      </div>
    </div>
  );
}
