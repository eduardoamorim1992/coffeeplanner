import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Link2, UserPlus, UsersRound, X } from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";
import { useDirectory } from "@/lib/teamDirectory";

const KEY = "convite-equipe:dispensado";

/** Enquanto o admin está sozinho na empresa, o próximo passo é chamar a equipe. */
export function InviteTeamCard() {
  const navigate = useNavigate();
  const { me, people, isAdmin } = useDirectory();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });
  if (hidden || !isAdmin || people.length !== 1 || people[0].id !== me?.id) return null;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* sem armazenamento: volta na próxima visita */
    }
  }

  return (
    <section aria-label="Convidar a equipe" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-border bg-card p-4">
      <UsersRound className="hidden h-5 w-5 shrink-0 text-primary sm:block" aria-hidden />
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="text-sm font-semibold">Traga a sua equipe</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Mande um link pelo WhatsApp e acompanhe a semana de cada pessoa em Equipe.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton variant="primary" onClick={() => navigate("/configuracoes?aba=empresa")} icon={<Link2 aria-hidden />}>
          Convidar por link
        </ActionButton>
        <ActionButton onClick={() => navigate("/equipe?novo=1")} icon={<UserPlus aria-hidden />}>
          Cadastrar
        </ActionButton>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar o convite da equipe"
          title="Uso sozinho"
          className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:h-8 sm:w-8"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
