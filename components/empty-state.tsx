import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./ui/button";

/**
 * A page with nothing to show yet: what it is for and the first thing to do,
 * instead of cards full of zeros.
 */
export default function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel empty-card", className)}>
      <span className="empty-card-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
        {actions && <div className="empty-card-actions">{actions}</div>}
      </div>
    </section>
  );
}
