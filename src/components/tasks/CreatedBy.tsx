import { useCreatorName } from "@/lib/creatorNames";
import type { TaskOrigin } from "@/types/db";

/** "Criada por Fulana": só aparece quando não foi a dona da agenda que criou. */
export function CreatedBy({ task, className }: { task: TaskOrigin; className?: string }) {
  const name = useCreatorName(task);
  return name ? <span className={className}>Criada por {name}</span> : null;
}
