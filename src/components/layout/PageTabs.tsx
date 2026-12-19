import type { LucideIcon } from "lucide-react";

export type PageTab<T extends string> = { value: T; label: string; icon?: LucideIcon };

/** Abas sublinhadas (estilo sistema). Escondidas no celular quando há barra inferior. */
export function PageTabs<T extends string>({
  tabs,
  value,
  onChange,
  className = "",
}: {
  tabs: PageTab<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={`flex gap-5 border-b border-border ${className}`}>
      {tabs.map(({ value: v, label, icon: Icon }) => {
        const active = v === value;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(v)}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors ${
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
            {label}
          </button>
        );
      })}
    </div>
  );
}
