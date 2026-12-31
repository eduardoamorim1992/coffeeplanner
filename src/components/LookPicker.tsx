import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { ACCENTS, LOOKS, loadLookFonts, useLook, type LookId } from "@/hooks/useLook";
import { useTheme } from "@/hooks/useTheme";

/** Uma telinha com as cores, a letra e as formas do tema, no claro ou no escuro de agora. */
function LookSample({ look, className }: { look: LookId; className: string }) {
  const { accent } = useLook();
  const { theme } = useTheme();
  const line = "h-1 rounded-full";
  return (
    <span
      aria-hidden
      data-look={look}
      data-accent={look === "classic" ? accent : undefined}
      className={`flex overflow-hidden bg-background text-foreground ${theme === "dark" ? "dark" : ""} ${className}`}
    >
      <span className="on-sidebar flex w-1/4 shrink-0 flex-col gap-1.5 border-r border-sidebar-border bg-sidebar p-1.5">
        <span className="h-2 w-2 rounded-full bg-primary" />
        <span className={`${line} bg-foreground/80`} />
        <span className={`${line} bg-muted-foreground/60`} />
        <span className={`${line} bg-muted-foreground/60`} />
      </span>
      <span className="canvas flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-2">
        <span className="flex items-center justify-between gap-1">
          <span className="heading text-sm font-semibold leading-none">Hoje</span>
          <span className="h-3 w-6 rounded bg-primary shadow-button" />
        </span>
        <span className="panel flex flex-col gap-1.5 p-1.5">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rotate-45 bg-danger" />
            <span className={`${line} w-4/5 bg-foreground/80`} />
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-info" />
            <span className={`${line} w-3/5 bg-foreground/80`} />
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
            <span className={`${line} w-2/3 bg-muted-foreground/50`} />
          </span>
        </span>
      </span>
    </span>
  );
}

/** Os temas, cada um com sua amostra. `detailed`: amostra maior e uma frase sobre o tema. */
export function LookOptions({ detailed = false }: { detailed?: boolean }) {
  const { look, setLook } = useLook();
  // As amostras mostram a letra de cada tema.
  useEffect(() => LOOKS.forEach((l) => loadLookFonts(l.id)), []);

  return (
    <fieldset className={`grid gap-3 ${detailed ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-3"}`}>
      <legend className="sr-only">Tema</legend>
      {LOOKS.map((l) => (
        <label key={l.id} className="group block cursor-pointer">
          <input
            type="radio"
            name={detailed ? "tema" : "tema-menu"}
            value={l.id}
            checked={look === l.id}
            onChange={() => setLook(l.id)}
            className="peer sr-only"
          />
          <span
            className={`block overflow-hidden rounded-md border border-border ring-offset-2 ring-offset-card transition-shadow peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring ${
              look === l.id ? "" : "group-hover:ring-2 group-hover:ring-muted-foreground/40"
            }`}
          >
            <LookSample look={l.id} className={detailed ? "h-28" : "h-[4.75rem]"} />
          </span>
          <span className={`mt-2 flex items-center gap-1 ${detailed ? "text-sm font-medium" : "text-xs"}`}>
            <span className="truncate">{l.label}</span>
            {look === l.id ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden /> : null}
          </span>
          {detailed ? <span className="mt-0.5 block text-xs text-muted-foreground">{l.description}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}

/** Bolinhas da cor de destaque (só o Clássico tem). */
export function AccentOptions() {
  const { accent, setAccent } = useLook();
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor de destaque">
      {ACCENTS.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={accent === a.id}
          aria-label={a.label}
          title={a.label}
          onClick={() => setAccent(a.id)}
          className={`flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-card transition ${accent === a.id ? "ring-2 ring-foreground/60" : "hover:scale-105"}`}
          style={{ backgroundColor: a.swatch }}
        >
          {accent === a.id ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} aria-hidden /> : null}
        </button>
      ))}
    </div>
  );
}

/** Botão no cabeçalho que abre os temas. Continua aberto ao escolher, para dar para comparar. */
export function LookMenu() {
  const { look } = useLook();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Temas"
        aria-label="Temas"
        aria-expanded={open}
        className="touch-target rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Palette className="h-[18px] w-[18px]" />
      </button>

      {open ? (
        <div className="panel absolute right-0 z-50 mt-2 w-[22rem] bg-popover p-3 text-popover-foreground shadow-menu">
          <LookOptions />
          {look === "classic" ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs text-muted-foreground">Cor de destaque</p>
              <AccentOptions />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
