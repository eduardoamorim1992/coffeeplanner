import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useAutoReload } from "@/hooks/useAutoReload";
import { openedText } from "@/lib/village/steps";
import { forgetVillage, loadVillage, onVillageGrowth } from "@/lib/village/store";

/** Componente invisível: mantém a vila em dia em todas as telas e avisa quando algo abre longe dela. */
export function VillageNews() {
  const { user, loading } = useAuthUser();
  const navigate = useNavigate();
  const userId = user?.id;

  useEffect(() => {
    if (loading) return;
    if (userId) void loadVillage();
    else forgetVillage();
  }, [userId, loading]);
  useAutoReload(loadVillage, Boolean(userId));

  useEffect(
    () =>
      onVillageGrowth((from, to) => {
        // Quem está vendo a vila já vê a novidade crescer.
        if (document.querySelector("[data-village-in-view]")) return;
        toast.success(openedText(from, to), {
          id: "vila",
          description: "Sua vila cresceu.",
          duration: 8000,
          action: { label: "Ver", onClick: () => navigate("/vila") },
        });
      }),
    [navigate]
  );
  return null;
}
