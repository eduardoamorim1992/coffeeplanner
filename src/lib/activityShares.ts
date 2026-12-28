import { supabase } from "@/lib/supabase";

/** IDs de usuários que aprovaram o pedido do solicitante para ver as atividades deles. */
export async function fetchApprovedShareTargetIds(
  requesterId: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from("activity_share_requests")
    .select("target_id")
    .eq("requester_id", requesterId)
    .eq("status", "approved");

  // Falha não é "ninguém compartilhou": quem chama mostra o erro.
  if (error) throw error;
  return (data || []).map((r) => r.target_id).filter(Boolean) as string[];
}
