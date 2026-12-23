import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { inputClass } from "@/components/ui/Modal";
import { linkColor, linkHost } from "@/lib/links";
import { LINK_COLORS, searchLinkIcons, type LinkVisual } from "@/lib/linkIcons";

/** Escolha de cor e ícone de um link. `preview` dá a inicial e a cor automática. */
export function LinkIconPicker({
  value,
  onChange,
  preview,
}: {
  value: LinkVisual;
  onChange: (v: LinkVisual) => void;
  preview: { titulo: string; url: string };
}) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => searchLinkIcons(q), [q]);
  const letra = (preview.titulo || linkHost(preview.url)).trim().charAt(0).toUpperCase() || "?";
  // Sem endereço ainda não há cor do site: mostra cinza.
  const autoColor = preview.url ? linkColor(preview.url) : "#64748b";
  const ativo = "ring-2 ring-primary ring-offset-2 ring-offset-background";

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Cor</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cor do ícone">
          <button
            type="button"
            aria-pressed={!value.cor}
            aria-label="Cor automática"
            title="Automática (pelo site)"
            onClick={() => onChange({ ...value, cor: null })}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white ${!value.cor ? ativo : ""}`}
            style={{ backgroundColor: autoColor }}
          >
            A
          </button>
          {LINK_COLORS.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={value.cor === c.key}
              aria-label={c.label}
              title={c.label}
              onClick={() => onChange({ ...value, cor: c.key })}
              className={`h-7 w-7 rounded-full ${value.cor === c.key ? ativo : ""}`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-muted-foreground">Ícone</p>
          <div className="relative w-40">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar ícone"
              aria-label="Buscar ícone"
              className={`${inputClass} h-7 pl-7 text-xs`}
            />
          </div>
        </div>
        <div className="max-h-60 space-y-2.5 overflow-y-auto rounded-md border border-border p-2">
          {!q.trim() ? (
            <div role="group" aria-label="Sem ícone">
              <button
                type="button"
                aria-pressed={!value.icone}
                aria-label="Sem ícone (inicial do nome)"
                title="Sem ícone: mostra a inicial do nome"
                onClick={() => onChange({ ...value, icone: null })}
                className={`flex h-8 items-center gap-2 rounded-md border px-2 text-xs transition-colors ${
                  !value.icone ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-semibold text-white" style={{ backgroundColor: autoColor }}>
                  {letra}
                </span>
                Inicial do nome
              </button>
            </div>
          ) : null}
          {groups.map((g) => (
            <div key={g.group} role="group" aria-label={g.group}>
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{g.group}</p>
              <div className="flex flex-wrap gap-1">
                {g.icons.map(({ key, label, Icon }) => {
                  const selected = value.icone === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selected}
                      aria-label={label}
                      title={label}
                      onClick={() => onChange({ ...value, icone: key })}
                      className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {groups.length === 0 ? <p className="px-1 py-2 text-xs text-muted-foreground">Nenhum ícone com esse nome.</p> : null}
        </div>
      </div>
    </div>
  );
}
