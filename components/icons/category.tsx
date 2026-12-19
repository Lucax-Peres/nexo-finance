import type { ReactNode } from "react";
import type { Icon, IconProps } from "@/components/icons";

/**
 * The Oika category icons: drawn here, on a 24px grid with a 1.5 hairline,
 * round caps and joins, so they sit next to Phosphor light without a seam.
 * A heavier `strokeWidth` from the call site thickens the line a little.
 */
const draw =
  (name: string, shapes: ReactNode): Icon => {
    const Drawn: Icon = ({ size = 24, className, strokeWidth, ...aria }) => {
      const w = Number(strokeWidth);
      const stroke = Number.isFinite(w) && w >= 2.25 ? 2 : "1.5";
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden={aria["aria-label"] ? undefined : (aria["aria-hidden"] ?? true)}
          aria-label={aria["aria-label"]}
          role={aria["aria-label"] ? "img" : undefined}
        >
          {shapes}
        </svg>
      );
    };
    Drawn.displayName = name;
    return Drawn;
  };

export type { IconProps };

/** A house: pitched roof, chimney and a door. */
export const home = draw(
  "HomeIcon",
  <>
    <path d="M3.5 11.5 12 4l8.5 7.5" />
    <path d="M5.5 10v10h13V10" />
    <path d="M10 20v-5a2 2 0 0 1 4 0v5" />
    <path d="M16.5 7V4.5" />
  </>,
);

/** A bowl with two wisps of steam. */
export const food = draw(
  "FoodIcon",
  <>
    <path d="M3.5 12h17c0 4.4-3.8 8-8.5 8s-8.5-3.6-8.5-8Z" />
    <path d="M9 4.5c-1 1.2 1 2.3 0 3.5" />
    <path d="M14 4.5c-1 1.2 1 2.3 0 3.5" />
  </>,
);

/** A bus seen from the front. */
export const transport = draw(
  "TransportIcon",
  <>
    <rect x="4.5" y="3.5" width="15" height="13" rx="3" />
    <path d="M4.5 10.5h15" />
    <path d="M8 16.5V20M16 16.5V20" />
    <path d="M8.5 13.5h.01M15.5 13.5h.01" />
  </>,
);

/** A shopping bag with a looped handle. */
export const shopping = draw(
  "ShoppingIcon",
  <>
    <path d="M5.5 8h13l-1 12h-11Z" />
    <path d="M9 8V7a3 3 0 0 1 6 0v1" />
    <path d="M9.5 12.5a2.5 2.5 0 0 0 5 0" />
  </>,
);

/** A cross with soft corners. */
export const health = draw(
  "HealthIcon",
  <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6Z" />,
);

/** A ticket with a perforation. */
export const leisure = draw(
  "LeisureIcon",
  <>
    <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" />
    <path d="M14.5 7v2M14.5 11v2M14.5 15v2" />
  </>,
);

/** A burst: the one-off that was not in the plan. */
export const sporadic = draw(
  "SporadicIcon",
  <>
    <circle cx="12" cy="12" r="2.5" />
    <path d="M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21" />
    <path d="M5.7 5.7l2.1 2.1M16.2 16.2l2.1 2.1M18.3 5.7l-2.1 2.1M7.8 16.2l-2.1 2.1" />
  </>,
);

/** A coin with an arrow going up. */
export const income = draw(
  "IncomeIcon",
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 16.5v-9" />
    <path d="m8.5 11 3.5-3.5 3.5 3.5" />
  </>,
);
