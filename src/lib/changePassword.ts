import type { AuthError } from "@supabase/supabase-js";
import { forgetOtherDevices } from "@/lib/notificationPush";
import { supabase } from "@/lib/supabase";

/**
 * Troca a senha de quem está na conta. O Supabase encerra o acesso dos outros
 * aparelhos; aqui, eles também param de receber avisos.
 * `others`: quantos saíram da lista de avisos. null = não deu para tirar.
 */
export async function changePassword(password: string): Promise<{ error: AuthError | null; others: number | null }> {
  const { error } = await supabase.auth.updateUser({ password, data: { senha_temporaria: false } });
  if (error) return { error, others: null };
  const others = await forgetOtherDevices().catch((e) => {
    console.warn("senha trocada, mas não deu para tirar os outros aparelhos dos avisos:", e);
    return null;
  });
  return { error: null, others };
}
