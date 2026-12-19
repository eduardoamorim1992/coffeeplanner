import type { ReactNode } from "react";
import AppSidebar from "@/components/AppSidebar";
import { AppHeader } from "@/components/AppHeader";

/** Estrutura padrão das telas internas: menu lateral + barra do topo + conteúdo rolável. */
export function AppShell({
  crumbs,
  children,
  maxWidth = "max-w-[1400px]",
}: {
  crumbs: string[];
  children: ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-background text-foreground">
      <AppSidebar />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AppHeader crumbs={crumbs} />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-10 pt-4 sm:px-4 md:px-6 md:pt-5">
          <div className={`mx-auto w-full ${maxWidth} space-y-5`}>{children}</div>
        </main>
      </div>
    </div>
  );
}
