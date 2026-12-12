/** The logo: a brayer, the hand roller that inks a block. `ink` is the color on the roller. */
export default function Brayer({ size = 24, className, ink = "#fff" }: { size?: number; className?: string; ink?: string }) {
  return (
    <svg width={size} height={size} viewBox="-2 4 60 60" aria-hidden="true" className={className}>
      <g transform="rotate(40 32 30)" strokeLinejoin="round" strokeLinecap="round">
        <rect x="12.5" y="41" width="39" height="15" rx="5.5" fill={ink} stroke="#1f2326" strokeWidth="2.6" />
        <path d="M18 51.8H40M44 51.8H45.5" stroke={ink === "#fff" ? "#1f2326" : "#fff"} strokeWidth="1.6" />
        <path d="M7.5 51V37.5Q7.5 33 12 33H52Q56.5 33 56.5 37.5V51H52.5V39H11.5V51Z" fill="#1f2326" />
        <path d="M14 35.8H36" stroke="#fff" strokeWidth="1.2" />
        <path d="M30 24H34V34H30Z" fill="#1f2326" />
        <path d="M28.3 21.5H35.7V26.5H28.3Z" fill="#fff" stroke="#1f2326" strokeWidth="2" />
        <path d="M28 21.5C25.2 13 25.5 4 28.5 .5Q32 -2.5 35.5 .5C38.5 4 38.8 13 36 21.5Z" fill="#1f2326" stroke="#1f2326" strokeWidth="1.5" />
        <path d="M34 4C35.5 8 35.3 13 34.2 18" fill="none" stroke="#fff" strokeWidth="1.7" />
      </g>
    </svg>
  );
}
