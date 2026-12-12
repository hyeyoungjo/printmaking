import { useEffect, useMemo, useRef, useState } from "react";
import { Slider } from "../film/Panels";
import { useEscape } from "../useEscape";

const STEP = 1 / 30; // one frame of most phone videos
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

/** Finds one moment of a video to use as a photo. The video itself is never kept. */
export default function FramePicker({ file, onPick, onClose }: { file: File; onPick: (frame: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const [length, setLength] = useState(0);
  const [time, setTime] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEscape(onClose);

  useEffect(() => {
    const v = video.current!;
    v.src = url; // set here, so it is also set again when the effect runs twice in development
    return () => { v.removeAttribute("src"); v.load(); };
  }, [url]);

  // Seeking takes a moment. While one is under way only the newest target is kept, so the picture follows the slider.
  const wanted = useRef<number | null>(null);
  const go = (t: number) => {
    const v = video.current!, to = Math.min(Math.max(0, t), Math.max(0, length - 0.001));
    v.pause();
    setTime(to);
    if (v.seeking) wanted.current = to;
    else v.currentTime = to;
  };
  const arrived = () => {
    if (wanted.current === null) return;
    video.current!.currentTime = wanted.current;
    wanted.current = null;
  };

  const use = () => {
    const v = video.current!, c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => (b ? onPick(b) : setError(true)), "image/jpeg", 0.95);
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog frames" role="dialog" aria-modal="true" aria-labelledby="frames-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="frames-title">Pick a frame</h2>
        {error ? <p className="error" role="alert">This browser can't show a picture from {file.name}. Try another browser or another video.</p> : (
          <>
            <video ref={video} muted playsInline preload="auto" onError={() => setError(true)} onSeeked={arrived}
              onLoadedMetadata={(e) => {
                if (!e.currentTarget.videoWidth) setError(true); // sound only, or a picture this browser can't decode
                setLength(e.currentTarget.duration);
              }}
              onLoadedData={() => setReady(true)} />
            <Slider label="Time" value={time} min={0} max={length || 1} step={0.01} fmt={clock} onChange={go} />
          </>
        )}
        <div className="btn-row end">
          {!error && <>
            <button className="btn" disabled={!ready} aria-label="One frame back" title="One frame back" onClick={() => go(time - STEP)}>‹</button>
            <button className="btn step-on" disabled={!ready} aria-label="One frame forward" title="One frame forward" onClick={() => go(time + STEP)}>›</button>
          </>}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          {!error && <button className="btn primary" disabled={!ready} onClick={use}>Use this frame</button>}
        </div>
      </div>
    </div>
  );
}
