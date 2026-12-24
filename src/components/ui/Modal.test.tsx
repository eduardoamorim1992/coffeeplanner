import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

const esc = () => fireEvent.keyDown(document, { key: "Escape" });

describe("Modal", () => {
  it("com uma janela sobre a outra, Esc fecha só a de cima", () => {
    const closeBelow = vi.fn();
    const closeAbove = vi.fn();
    const both = (above: boolean) => (
      <>
        <Modal open onClose={closeBelow} title="Editar atividade" />
        <Modal open={above} onClose={closeAbove} title="Excluir atividade?" />
      </>
    );
    const { rerender } = render(both(true));
    esc();
    expect(closeAbove).toHaveBeenCalledTimes(1);
    expect(closeBelow).not.toHaveBeenCalled();

    rerender(both(false));
    esc();
    expect(closeBelow).toHaveBeenCalledTimes(1);
  });

  it("quando algo se perderia, só o botão fecha", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Colaborador cadastrado" dismissable={false}>
        senha temporária
      </Modal>
    );
    esc();
    fireEvent.mouseDown(screen.getByRole("dialog").previousElementSibling as Element);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("tem nome e descrição para leitores de tela", () => {
    render(<Modal open onClose={vi.fn()} title="Copiar o mês" description="Feriados ficam de fora." />);
    expect(screen.getByRole("dialog", { name: "Copiar o mês" })).toHaveAccessibleDescription("Feriados ficam de fora.");
  });
});
