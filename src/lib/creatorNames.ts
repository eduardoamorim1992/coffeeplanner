import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { useDirectory } from "@/lib/teamDirectory";
import type { TaskOrigin } from "@/types/db";

/**
 * Nome de quem criou uma atividade na agenda de outra pessoa. O colaborador não
 * tem o gestor na lista de pessoas dele: o nome é buscado uma vez e guardado.
 */
let names: Record<string, string> = {};
const wanted = new Set<string>();
const listeners = new Set<() => void>();

async function load() {
  const ids = [...wanted];
  wanted.clear();
  const { data, error } = await supabase.from("users").select("id, nome").in("id", ids);
  // Sem resposta, tenta de novo na próxima vez que a atividade aparecer.
  if (error) return;
  const found = new Map((data as { id: string; nome: string | null }[]).map((u) => [u.id, u.nome ?? ""]));
  // Quem já saiu do sistema fica sem nome, e não é procurado outra vez.
  names = { ...names, ...Object.fromEntries(ids.map((id) => [id, found.get(id) ?? ""])) };
  listeners.forEach((l) => l());
}

function ask(id: string) {
  if (id in names || wanted.has(id)) return;
  // As atividades da tela pedem juntas: uma consulta só.
  if (wanted.size === 0) window.setTimeout(() => void load(), 0);
  wanted.add(id);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** "você", o nome da pessoa, ou vazio quando foi a dona da agenda que criou. */
export function useCreatorName({ user_id, criado_por }: TaskOrigin): string {
  const { me, people } = useDirectory();
  const loaded = useSyncExternalStore(subscribe, () => names, () => names);
  const id = criado_por && criado_por !== user_id ? criado_por : "";
  const known = !id ? "" : id === me?.id ? "você" : (people.find((p) => p.id === id)?.nome ?? "");
  useEffect(() => {
    if (id && !known) ask(id);
  }, [id, known]);
  return known || (id ? (loaded[id] ?? "") : "");
}
