import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

/** Trocar de janela toda hora não vira um pedido por troca. */
const GAP_MS = 30_000;
/** A tela que fica sempre na frente nunca "volta": pergunta de tempos em tempos. */
const EVERY_MS = 5 * 60_000;

/**
 * Trocar a senha encerra a sessão dos outros aparelhos no servidor, mas a tela
 * já aberta neles só notaria quando o acesso vencesse, em até 1 hora. Por isso
 * ela pergunta sempre que volta a aparecer. Se a sessão acabou, o Supabase
 * tira a conta deste aparelho, e a tela vai para o login.
 */
export function watchSession(): () => void {
  // Ao abrir, a página já pergunta (getMyProfile).
  let askedAt = Date.now();
  let timer = window.setTimeout(onReturn, EVERY_MS);

  async function ask(): Promise<void> {
    const { data, error } = await supabase.auth.getSession();
    // Com o acesso na mão, a pergunta não segura os outros pedidos da tela.
    const failed = data.session ? (await supabase.auth.getUser(data.session.access_token)).error : error;
    if (isAuthSessionMissingError(failed)) {
      toast.info("Este aparelho saiu da conta", {
        description: "Se você trocou a senha, entre com a nova.",
        duration: 10_000,
      });
    } else if (failed) throw failed;
  }

  function onReturn(): void {
    if (document.visibilityState !== "visible") return;
    const soon = Math.abs(Date.now() - askedAt) < GAP_MS;
    window.clearTimeout(timer);
    timer = window.setTimeout(onReturn, soon ? GAP_MS : EVERY_MS);
    if (soon) return;
    askedAt = Date.now();
    // Sem internet: pergunta de novo assim que ela voltar.
    ask().catch(() => (askedAt = 0));
  }

  document.addEventListener("visibilitychange", onReturn);
  window.addEventListener("focus", onReturn);
  window.addEventListener("online", onReturn);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onReturn);
    window.removeEventListener("focus", onReturn);
    window.removeEventListener("online", onReturn);
  };
}
