/**
 * AptiWise logo mark: a family (parent and child) under a roof that is also the letter A.
 * White mark on the teal tile from `.brand-mark`; size comes from className (default 36 px).
 */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span className={`brand-mark ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" className="size-[76%]" fill="currentColor">
        <path
          d="M14 84 L50 16 L86 84"
          fill="none"
          stroke="currentColor"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="43" cy="55" r="7" />
        <path d="M31 84 a12 12 0 0 1 24 0 z" />
        <circle cx="61" cy="65" r="5.5" />
        <path d="M52 84 a9 9 0 0 1 18 0 z" />
      </svg>
    </span>
  );
}
