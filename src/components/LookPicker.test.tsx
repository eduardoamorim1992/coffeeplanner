import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LOOKS, setLook } from "@/hooks/useLook";
import { LookMenu, LookOptions } from "./LookPicker";

const menuButton = () => screen.getByRole("button", { name: "Temas" });
const accents = () => screen.queryByRole("radiogroup", { name: "Cor de destaque" });

afterEach(() => {
  act(() => setLook("classic"));
  localStorage.clear();
});

describe("LookMenu", () => {
  it("troca o tema na hora e continua aberto para comparar", () => {
    render(<LookMenu />);
    fireEvent.click(menuButton());
    expect(screen.getByRole("radio", { name: "Clássico" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "Ciberpunk" }));
    expect(document.documentElement.dataset.look).toBe("cyberpunk");
    expect(screen.getByRole("radio", { name: "Ciberpunk" })).toBeChecked();
  });

  it("só o Clássico tem cor de destaque", () => {
    render(<LookMenu />);
    fireEvent.click(menuButton());
    expect(accents()).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Minimalista" }));
    expect(accents()).not.toBeInTheDocument();
  });

  it("fecha com Esc, devolvendo o foco ao botão, e com um clique fora", () => {
    render(<LookMenu />);
    fireEvent.click(menuButton());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();

    fireEvent.click(menuButton());
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });
});

describe("LookOptions", () => {
  it("em Configurações, cada tema vem com uma frase", () => {
    render(<LookOptions detailed />);
    LOOKS.forEach((l) => expect(screen.getByText(l.description)).toBeInTheDocument());
    expect(screen.getAllByRole("radio")).toHaveLength(LOOKS.length);
  });
});
