/** The app's name, everywhere a person reads it. */
export const BRAND = "Oika";

/**
 * The mark: a roof over an "o". Oika comes from the Greek oikos, the house,
 * whose management (oikonomia) gave "economia" its name.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 27 32 12l20 15"
        fill="none"
        stroke="var(--brand-roof, #5ee0cf)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="32"
        cy="38.5"
        r="9.5"
        fill="none"
        stroke="var(--brand-o, #edf7ff)"
        strokeWidth="5.5"
      />
      <path
        d="M16 54h32"
        stroke="var(--brand-roof, #5ee0cf)"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
