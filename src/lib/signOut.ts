import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

/**
 * Sai da conta só neste aparelho: sem o `scope`, o Supabase encerra a sessão em todos.
 * false = não saiu. Sem falar com o servidor, a conta continua aberta no navegador.
 */
export async function signOutHere(): Promise<boolean> {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (!error) return true;
  // A senha mudou em outro aparelho, e o acesso daqui já tinha vencido: vem erro, mas a conta saiu.
  if (!isAuthRetryableFetchError(error) && !(await supabase.auth.getSession()).data.session) return true;
  toast.error("Não foi possível sair", { description: "Confira a internet e tente de novo." });
  return false;
}
