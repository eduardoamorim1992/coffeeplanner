import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { Toaster } from "sonner";

import { DesktopNotifyProvider } from "@/contexts/DesktopNotifyContext";
import { AuthHtmlChrome } from "@/components/AuthHtmlChrome";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { NotificationEngine } from "@/components/notifications/NotificationEngine";
import { VillageNews } from "@/components/village/VillageNews";
import { PageLoader } from "@/components/PageLoader";
import Login from "@/pages/Login";
import Landing from "@/pages/Landing";
import NotFound from "@/pages/NotFound";

// Páginas carregadas sob demanda: o login abre rápido e cada tela
// baixa o próprio código só quando é visitada.
const DivisionPage = lazy(() => import("@/pages/DivisionPage"));
const Dashboard = lazy(() => import("@/components/Dashboard"));
const Contato = lazy(() => import("@/pages/Contato"));
const Cadastro = lazy(() => import("@/pages/Cadastro"));
const CadastroObrigado = lazy(() => import("@/pages/CadastroObrigado"));
const AguardandoAprovacao = lazy(() => import("@/pages/AguardandoAprovacao"));
const AdminUsers = lazy(() => import("@/pages/AdminUsers"));
const CompartilhamentoAtividades = lazy(() => import("@/pages/CompartilhamentoAtividades"));
const DefinirSenha = lazy(() => import("@/pages/DefinirSenha"));
const Inicio = lazy(() => import("@/pages/Inicio"));
const Tarefas = lazy(() => import("@/pages/Tarefas"));
const Equipe = lazy(() => import("@/pages/Equipe"));
const Configuracoes = lazy(() => import("@/pages/Configuracoes"));
const SemEmpresa = lazy(() => import("@/pages/SemEmpresa"));
const AssinaturaPendente = lazy(() => import("@/pages/AssinaturaPendente"));
const Links = lazy(() => import("@/pages/Links"));
const Vila = lazy(() => import("@/pages/Vila"));
const Termos = lazy(() => import("@/pages/Termos"));
const Privacidade = lazy(() => import("@/pages/Privacidade"));
import { useAuthUser } from "@/hooks/useAuthUser";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTheme } from "@/hooks/useTheme";
import { supabase } from "@/lib/supabase";
import { getPreferences } from "@/lib/preferences";
import { watchSession } from "@/lib/sessionWatch";
import { getMyProfile } from "@/lib/tasks";
import { LoadError } from "@/components/ui/LoadError";
import { billingAccess, loadOrgContext } from "@/lib/organization";

/** Logo abaixo da barra do topo (3.5rem, mais o recorte da tela do celular). */
const NOTICE_TOP = { top: "calc(4rem + env(safe-area-inset-top, 0px))" };

/** /app → tela inicial escolhida em Configurações (padrão: Início). */
function HomeRedirect() {
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    const home = getPreferences().home;
    if (home === "agenda") {
      void getMyProfile().then((p) => setTo(p ? `/user/${p.id}` : "/inicio"));
    } else {
      setTo(home === "tarefas" ? "/tarefas" : home === "dashboard" ? "/dashboard" : "/inicio");
    }
  }, []);
  return to ? <Navigate to={to} replace /> : <PageLoader label="Abrindo…" />;
}

type Gate = "idle" | "loading" | "ok" | "failed" | "pending" | "no_profile" | "forbidden" | "no_org" | "suspended" | "billing";

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  /** Só libera para role "admin" (lido do banco, não do localStorage). */
  requireAdmin?: boolean;
}) {
  const { user, loading: authLoading } = useAuthUser();
  const [gate, setGate] = useState<Gate>("idle");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setGate("idle");
      return;
    }

    let cancelled = false;
    setGate("loading");

    (async () => {
      const { data: byId, error: errId } = await supabase
        .from("users")
        .select("aprovado, role")
        .eq("id", user.id)
        .maybeSingle();

      if (cancelled) return;

      let row = byId;
      let failed = Boolean(errId);
      if ((errId || !row) && user.email) {
        const email = user.email.trim().toLowerCase();
        const { data: byEmail, error: errEmail } = await supabase
          .from("users")
          .select("aprovado, role")
          .eq("email", email)
          .maybeSingle();
        if (cancelled) return;
        if (!errEmail && byEmail) row = byEmail;
        failed ||= Boolean(errEmail);
      }

      if (!row) {
        // Falha de conexão não é conta sem perfil: a pessoa continua logada.
        setGate(failed ? "failed" : "no_profile");
        return;
      }

      // Multiempresa: conta sem empresa ou empresa suspensa. Se o banco ainda
      // não tiver a migração, o contexto vem "unavailable" e nada muda.
      const org = await loadOrgContext();
      if (cancelled) return;
      if (org.status === "ready" && org.context) {
        if (!org.context.organization) {
          setGate("no_org");
          return;
        }
        if (org.context.organization.status === "suspensa" && !org.context.isPlatformAdmin) {
          setGate("suspended");
          return;
        }
        // Teste grátis encerrado sem pagamento: só a tela de assinatura.
        if (billingAccess(org.context.organization) === "bloqueada" && !org.context.isPlatformAdmin) {
          setGate("billing");
          return;
        }
      }

      const pendente =
        row.aprovado === false && row.role !== "admin";

      if (pendente) {
        setGate("pending");
        return;
      }

      if (requireAdmin && row.role !== "admin") {
        setGate("forbidden");
        return;
      }

      setGate("ok");
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email, authLoading, requireAdmin, attempt]);

  if (authLoading || (user && gate === "loading")) {
    return <PageLoader label="Carregando sessão…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Conta criada com senha temporária: troca a senha antes de tudo.
  if (user.user_metadata?.senha_temporaria === true) {
    return <Navigate to="/definir-senha" replace />;
  }

  if (gate === "pending") {
    return <Navigate to="/aguardando-aprovacao" replace />;
  }

  if (gate === "no_profile") {
    return <Navigate to="/login" replace />;
  }

  if (gate === "failed") {
    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-md items-center p-4">
        <LoadError message="Não foi possível abrir a sua conta. Confira a conexão." onRetry={() => setAttempt((n) => n + 1)} />
      </main>
    );
  }

  if (gate === "forbidden") {
    return <Navigate to="/inicio" replace />;
  }

  if (gate === "no_org") {
    return <SemEmpresa kind="sem-empresa" />;
  }

  if (gate === "suspended") {
    return <SemEmpresa kind="suspensa" />;
  }

  if (gate === "billing") {
    return <AssinaturaPendente />;
  }

  // Evita renderizar a página protegida antes de o gate terminar.
  if (gate !== "ok") {
    return <PageLoader label="Carregando sessão…" />;
  }

  return <>{children}</>;
}

export default function App() {
  const { theme } = useTheme();
  const isMobile = useIsMobile();
  useEffect(watchSession, []);
  return (
    // A tela atual continua visível enquanto a próxima carrega, sem piscar.
    <BrowserRouter future={{ v7_startTransition: true }}>
      <AuthHtmlChrome />
      <DesktopNotifyProvider>
        <Toaster
          theme={theme}
          richColors
          closeButton
          pauseWhenPageIsHidden
          // No computador, no canto: não cobre o topo nem o que está sendo lido.
          position={isMobile ? "top-center" : "bottom-right"}
          // No celular, abaixo da barra do topo: menu, busca e sino seguem ao alcance.
          offset={isMobile ? NOTICE_TOP : undefined}
          mobileOffset={NOTICE_TOP}
          expand
          visibleToasts={4}
          toastOptions={{
            classNames: {
              toast:
                "min-h-[48px] text-sm touch-manipulation",
            },
          }}
        />
        <PwaInstallPrompt />
        <NotificationEngine />
        <VillageNews />
        <Suspense fallback={<PageLoader />}>
        <Routes>

        <Route path="/login" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/cadastro/obrigado" element={<CadastroObrigado />} />
        <Route path="/aguardando-aprovacao" element={<AguardandoAprovacao />} />
        <Route path="/definir-senha" element={<DefinirSenha />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/users"
          element={
            <ProtectedRoute requireAdmin>
              <AdminUsers />
            </ProtectedRoute>
          }
        />

        <Route path="/alterar-senha" element={<Navigate to="/configuracoes?aba=seguranca" replace />} />
        <Route
          path="/links"
          element={
            <ProtectedRoute>
              <Links />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <HomeRedirect />
            </ProtectedRoute>
          }
        />

        <Route
          path="/inicio"
          element={
            <ProtectedRoute>
              <Inicio />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vila"
          element={
            <ProtectedRoute>
              <Vila />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tarefas"
          element={
            <ProtectedRoute>
              <Tarefas />
            </ProtectedRoute>
          }
        />

        <Route
          path="/equipe"
          element={
            <ProtectedRoute>
              <Equipe />
            </ProtectedRoute>
          }
        />

        <Route
          path="/configuracoes"
          element={
            <ProtectedRoute>
              <Configuracoes />
            </ProtectedRoute>
          }
        />

        <Route
          path="/compartilhamentos"
          element={
            <ProtectedRoute>
              <CompartilhamentoAtividades />
            </ProtectedRoute>
          }
        />

        <Route
          path="/user/:userId"
          element={
            <ProtectedRoute>
              <DivisionPage />
            </ProtectedRoute>
          }
        />

        <Route path="/" element={<Landing />} />
        <Route path="/contato" element={<Contato />} />
        <Route path="/termos" element={<Termos />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="*" element={<NotFound />} />

        </Routes>
        </Suspense>
      </DesktopNotifyProvider>
    </BrowserRouter>
  );
}
