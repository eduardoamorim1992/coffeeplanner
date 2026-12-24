import { toast } from "sonner";

/** Avisa que algo foi feito e oferece desfazer. */
export function toastUndo(message: string, undo: () => Promise<unknown>): void {
  toast.success(message, {
    duration: 8000,
    action: {
      label: "Desfazer",
      onClick: () => {
        undo()
          .then(() => toast("Desfeito"))
          .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Não foi possível desfazer."));
      },
    },
  });
}
