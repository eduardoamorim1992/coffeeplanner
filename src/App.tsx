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
import { TaskReminders } from "@/components/TaskReminders";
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
const AlterarSenha = lazy(() => import("@/pages/AlterarSenha"));
const DefinirSenha = lazy(() => import("@/pages/DefinirSenha"));
import { useAuthUser } from "@/hooks/useAuthUser";
import { supabase } from "@/lib/supabase";

type Gate = "idle" | "loading" | "ok" | "pending" | "no_profile" | "forbidden";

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
      if ((errId || !row) && user.email) {
        const email = user.email.trim().toLowerCase();
        const { data: byEmail, error: errEmail } = await supabase
          .from("users")
          .select("aprovado, role")
          .eq("email", email)
          .maybeSingle();
        if (!cancelled && !errEmail && byEmail) {
          row = byEmail;
        }
      }

      if (!row) {
        setGate("no_profile");
        return;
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
  }, [user?.id, user?.email, authLoading, requireAdmin]);

  if (authLoading || (user && gate === "loading")) {
    return <PageLoader label="Carregando sessão…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (gate === "pending") {
    return <Navigate to="/aguardando-aprovacao" replace />;
  }

  if (gate === "no_profile") {
    return <Navigate to="/login" replace />;
  }

  if (gate === "forbidden") {
    return <Navigate to="/dashboard" replace />;
  }

  // Evita renderizar a página protegida antes de o gate terminar.
  if (gate !== "ok") {
    return <PageLoader label="Carregando sessão…" />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthHtmlChrome />
      <DesktopNotifyProvider>
        <Toaster
          richColors
          closeButton
          position="top-center"
          expand
          visibleToasts={4}
          toastOptions={{
            classNames: {
              toast:
                "min-h-[48px] text-base sm:text-sm touch-manipulation",
            },
          }}
        />
        <PwaInstallPrompt />
        <TaskReminders />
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

        <Route
          path="/alterar-senha"
          element={
            <ProtectedRoute>
              <AlterarSenha />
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
        <Route path="*" element={<NotFound />} />

        </Routes>
        </Suspense>
      </DesktopNotifyProvider>
    </BrowserRouter>
  );
}
