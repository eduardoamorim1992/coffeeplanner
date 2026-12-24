import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** Cartão padrão das telas internas, com cabeçalho opcional. */
export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  bodyClassName = "p-4",
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`rounded-lg border border-border bg-card text-card-foreground ${className}`}>
      {title || actions ? (
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {title ? <h2 className="truncate text-sm font-semibold">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </header>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Indicador numérico (KPI). Com `to`, leva à lista por trás do número. */
export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = "default",
  to,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "danger" | "success" | "warning";
  to?: string;
}) {
  const toneClass =
    tone === "danger"
      ? "text-red-700 dark:text-red-400"
      : tone === "success"
        ? "text-emerald-700 dark:text-emerald-400"
        : tone === "warning"
          ? "text-amber-700 dark:text-amber-400"
          : "text-foreground";
  const boxClass = "block rounded-lg border border-border bg-card p-4";
  const content = (
    <>
      <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span className="truncate">{label}</span>
        {icon ? <span className={`shrink-0 [&_svg]:h-4 [&_svg]:w-4 ${tone === "default" ? "" : toneClass}`}>{icon}</span> : null}
      </div>
      <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</div>
      {hint ? <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{hint}</div> : null}
    </>
  );
  return to ? (
    <Link to={to} className={`${boxClass} transition-colors hover:bg-muted/50`}>
      {content}
    </Link>
  ) : (
    <div className={boxClass}>{content}</div>
  );
}

/** Estado vazio de listas. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center px-4 py-8 text-center ${className}`}>
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:h-5 [&_svg]:w-5">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
