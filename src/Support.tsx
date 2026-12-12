import { useEffect, useRef, useState } from "react";

const PAGE = "https://ko-fi.com/heyyoungsoul";

/** Opens Ko-fi's form in a small window over the page. Nothing from Ko-fi loads before that. */
export default function Support({ up = false }: { up?: boolean }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // closes this window only, not the tool in use behind it
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open]);

  return (
    <div className="support">
      <button ref={button} className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9h13v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM17 10.5h1.5a2.7 2.7 0 0 1 0 5.5H17M8 5.5c-1-1 1-1.8 0-3M12.5 5.5c-1-1 1-1.8 0-3" />
        </svg>
        Buy me a coffee
      </button>
      {open && (
        <>
          <div className="support-away" onClick={() => setOpen(false)} />
          <div className={`support-pop ${up ? "up" : ""}`} role="dialog" aria-label="Buy me a coffee">
            <div className="support-head">
              <a href={PAGE} target="_blank" rel="noopener noreferrer">Open in Ko-fi</a>
              <button className="icon" aria-label="Close" onClick={() => setOpen(false)}>×</button>
            </div>
            <div className="support-frame"><iframe title="Ko-fi" src={`${PAGE}/?hidefeed=true&widget=true&embed=true&preview=true`} /></div>
          </div>
        </>
      )}
    </div>
  );
}
