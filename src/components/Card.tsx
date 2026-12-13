import type { ReactNode } from "react";

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, subtitle, action, children, className = "" }: CardProps) {
  return (
    <section className={`rounded-lg border border-ink-700 bg-ink-900/50 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm text-paper">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs text-paper-dim">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h1 className="text-xl text-paper">{title}</h1>
      {subtitle && <p className="mt-2 text-sm text-paper-dim">{subtitle}</p>}
    </div>
  );
}
