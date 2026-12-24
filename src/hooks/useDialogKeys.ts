import { useEffect, useRef, type RefObject } from "react";

/** Janelas abertas, da mais antiga à do topo: só a do topo responde ao teclado. */
const stack: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Prende o teclado dentro de `ref` enquanto `open`: Tab dá a volta, Esc chama
 * `onEscape` e, ao fechar, o foco volta para onde estava. Com uma janela sobre
 * a outra, só a de cima responde.
 */
export function useDialogKeys(
  open: boolean,
  ref: RefObject<HTMLElement>,
  onEscape: () => void,
  initialFocus: string
): void {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;
    const id = Symbol("dialog");
    stack.push(id);
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;

    // Foca o primeiro campo (ou o próprio painel).
    const frame = requestAnimationFrame(() => {
      if (panel?.contains(document.activeElement)) return;
      (panel?.querySelector<HTMLElement>(initialFocus) ?? panel)?.focus();
    });

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onEscapeRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panel.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      cancelAnimationFrame(frame);
      stack.splice(stack.indexOf(id), 1);
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
