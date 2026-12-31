import type { ReactNode } from "react";
import AppSidebar from "@/components/AppSidebar";
import { AppHeader, type Crumb } from "@/components/AppHeader";
import { QuickInsightCapture } from "@/components/QuickInsightCapture";

/** Estrutura padrão das telas internas: menu lateral + barra do topo + conteúdo rolável. */
export function AppShell({
  crumbs,
  children,
  maxWidth = "max-w-[1400px]",
}: {
  crumbs: Crumb[];
  children: ReactNode;
  maxWidth?: string;
}) {
  const last = crumbs[crumbs.length - 1];
  const label = typeof last === "string" ? last : last?.label ?? "";
  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-background text-foreground">
      <AppSidebar />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AppHeader crumbs={crumbs} />
        {/* relative: o que é posicionado fica preso aqui e não aumenta a página inteira. */}
        <main className="canvas relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-24 pt-4 sm:px-4 md:px-6 md:pb-10 md:pt-5">
          {/* Tela estreita ou larga, o conteúdo começa sempre na mesma margem. */}
          <div className="mx-auto w-full max-w-[1400px]">
            <div className={`w-full ${maxWidth} space-y-5`}>{children}</div>
          </div>
        </main>
      </div>
      <QuickInsightCapture contextLabel={label} />
    </div>
  );
}
