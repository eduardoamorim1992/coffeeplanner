import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";

/** Página 404 com o visual do sistema. */
export default function NotFound() {
  usePageTitle("Página não encontrada");
  const navigate = useNavigate();

  return (
    <main className="canvas flex min-h-[100dvh] items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Compass className="h-7 w-7" aria-hidden />
        </div>
        <p className="text-sm font-semibold text-primary">Erro 404</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O endereço pode ter mudado ou não existe mais.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar
          </button>
          <Link
            to="/app"
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-button hover:opacity-90"
          >
            Ir para o início
          </Link>
        </div>
      </div>
    </main>
  );
}
