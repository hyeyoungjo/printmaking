/** Plain link, so nothing from Ko-fi loads until someone chooses to go there. */
export default function Support() {
  return (
    <a className="btn small support" href="https://ko-fi.com/heyyoungsoul" target="_blank" rel="noopener noreferrer">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9h13v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM17 10.5h1.5a2.7 2.7 0 0 1 0 5.5H17M8 5.5c-1-1 1-1.8 0-3M12.5 5.5c-1-1 1-1.8 0-3" />
      </svg>
      Buy me a coffee
    </a>
  );
}
