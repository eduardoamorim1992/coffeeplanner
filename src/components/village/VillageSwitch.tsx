import { toast } from "sonner";
import { Row, Toggle } from "@/components/settings/SettingsRow";
import { showVillage, useVillage } from "@/lib/village/store";

/** Mostrar ou esconder a vila. Sem vila para mostrar, a opção não aparece. */
export function VillageSwitch() {
  const village = useVillage();
  if (!village) return null;
  const change = (on: boolean) => {
    showVillage(on).then(
      () => toast.success(on ? "A vila voltou para o Início" : "A vila saiu do Início"),
      (e: Error) => toast.error(e.message)
    );
  };
  return (
    <Row
      label="Mostrar a vila no Início"
      hint="Vale para todos os seus aparelhos. Escondida, ela para de avisar, mas as atividades continuam contando."
    >
      <Toggle checked={village.on} onChange={change} label="Mostrar a vila no Início" />
    </Row>
  );
}
