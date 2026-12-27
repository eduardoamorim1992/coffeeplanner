import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

/**
 * Sai da conta só neste aparelho: sem o `scope`, o Supabase encerra a sessão em todos.
 * false = não saiu. Sem falar com o servidor, a conta continua aberta no navegador.
 */
export async function signOutHere(): Promise<boolean> {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) toast.error("Não foi possível sair", { description: "Confira a internet e tente de novo." });
  return !error;
}
