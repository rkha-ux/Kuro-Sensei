// ChottoBot's mark: the hiragana ち (from ちょっと) drawn as one line, with an eye in its bowl.
// This is the small-size cut (thicker line, bigger eye), drawn for the 16-24px sizes the app uses.
// Masters and guidelines: brand/chottobot/.
export function ChottoMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={`shrink-0 text-accent ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" strokeLinejoin="round">
        <path d="M52 82H184" />
        <path d="M122 42L104 138" />
        <path d="M104 138C136 110 204 108 204 162C204 210 148 222 100 204" />
      </g>
      <circle cx="164" cy="160" r="19" fill="currentColor" />
    </svg>
  );
}
