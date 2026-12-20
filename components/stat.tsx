import type { ReactNode } from "react";
import { cn } from "./ui/button";

type StatTone = "income" | "expense" | "warning";

/**
 * One figure of a page, the same on every page: a sentence-case label (12px,
 * with an optional 14px icon before it), the value in the serif (24 to 28px)
 * and a line of meta in the sans (12px). Styles: app/styles/system.css.
 *
 * Put stats inside a <StatStrip>, which draws them as one bordered strip with
 * hairline dividers, like the Overview hero. `className` keeps a page's own
 * hooks (".recurring-stat.main", ".cal-stat.due"); `valueClassName` goes on
 * the <strong> that holds the value. `tone` colours the value. `children`
 * come after the meta (a progress bar, for example).
 */
export function Stat({
  label,
  value,
  meta,
  icon,
  tone,
  as: Tag = "div",
  className,
  valueClassName,
  children,
}: {
  label: ReactNode;
  value: ReactNode;
  meta?: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
  as?: "div" | "article" | "li";
  className?: string;
  valueClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Tag className={cn("metric", tone && `metric-${tone}`, className)}>
      <span className="metric-label">
        {icon && (
          <span className="metric-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        {label}
      </span>
      <strong className={cn("metric-value", valueClassName)}>{value}</strong>
      {meta != null && meta !== "" && <small className="metric-meta">{meta}</small>}
      {children}
    </Tag>
  );
}

/**
 * The bordered strip that groups a page's stats. `label` names the group for
 * screen readers (the aria-label of the section, or of the div as a group).
 */
export function StatStrip({
  label,
  as: Tag = "section",
  className,
  children,
}: {
  label: string;
  as?: "section" | "div";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={cn("metric-strip", className)}
      role={Tag === "div" ? "group" : undefined}
      aria-label={label}
    >
      {children}
    </Tag>
  );
}
