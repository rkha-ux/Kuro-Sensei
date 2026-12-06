// Kuro's mark: the ring with the four dots of 黒 (灬) beneath it, in the brand bronze.
// This is the small-size cut (thicker ring, bigger dots), drawn for the 16-24px sizes the app uses.
// Masters and guidelines: brand/logo/.
export function KuroMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={`shrink-0 text-accent ${className}`}>
      <g fill="currentColor">
        <path
          fillRule="evenodd"
          d="M128 14a78 78 0 1 1 0 156a78 78 0 1 1 0-156zm0 50a28 28 0 1 0 0 56a28 28 0 1 0 0-56z"
        />
        <circle cx="48" cy="206" r="20" />
        <circle cx="102" cy="228" r="20" />
        <circle cx="154" cy="228" r="20" />
        <circle cx="208" cy="206" r="20" />
      </g>
    </svg>
  );
}
