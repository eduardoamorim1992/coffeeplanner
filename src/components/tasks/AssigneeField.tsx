import { useState, type KeyboardEvent } from "react";
import { Field, inputClass } from "@/components/ui/Modal";
import { normalizeText, type Assignees } from "@/lib/tasks";
import type { TaskPerson } from "@/lib/uiStore";

/** Com mais gente do que isto, aparece a busca. */
const SEARCH_ABOVE = 8;

/** Escolhe uma ou mais pessoas da equipe. Sempre fica pelo menos uma marcada. */
export function AssigneeField({ team, value, onChange }: { team: TaskPerson[]; value: Assignees; onChange: (v: Assignees) => void }) {
  const [query, setQuery] = useState("");
  const { self, ids } = value;
  const all = team.every((p) => ids.includes(p.id));
  const shown = team.filter((p) => normalizeText(p.nome).includes(normalizeText(query.trim())));

  /** A primeira pessoa marcada toma o lugar do "Eu"; sem ninguém, volta para "Eu". */
  const choose = (next: string[]) => onChange({ self: next.length === 0 || (self && ids.length > 0), ids: next });
  const toggle = (id: string) => choose(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

  /** Uma parada só do Tab; as setas andam entre as pessoas, como na prioridade. */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const chips = [...e.currentTarget.querySelectorAll("button")];
    chips[(chips.indexOf(e.target as HTMLButtonElement) + step + chips.length) % chips.length]?.focus();
  }

  const chip = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      tabIndex={key === "eu" ? 0 : -1}
      onClick={onClick}
      className={`h-9 max-w-full truncate rounded-md border px-3 text-[13px] transition-colors sm:h-8 ${
        on ? "border-primary bg-primary/10 font-medium text-foreground" : "border-input text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );

  return (
    <Field label="Para quem">
      {team.length > SEARCH_ABOVE ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter marca a primeira pessoa achada, em vez de salvar a atividade.
            if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            if (!query.trim() || !shown[0]) return;
            toggle(shown[0].id);
            setQuery("");
          }}
          placeholder="Buscar pessoa da equipe"
          aria-label="Buscar pessoa da equipe"
          className={`${inputClass} mb-2`}
        />
      ) : null}
      <div role="toolbar" aria-label="Para quem" onKeyDown={onKeyDown} className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {chip("eu", "Eu", self, () => onChange({ self: !self || ids.length === 0, ids }))}
        {team.length > 1 ? chip("equipe", "Toda a equipe", all, () => choose(all ? [] : team.map((p) => p.id))) : null}
        {shown.map((p) => chip(p.id, p.nome, ids.includes(p.id), () => toggle(p.id)))}
      </div>
    </Field>
  );
}
