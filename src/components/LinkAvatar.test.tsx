import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { LinkAvatar } from "./LinkAvatar";

describe("LinkAvatar", () => {
  it("mostra o ícone e a cor escolhidos", () => {
    const { container } = render(
      <LinkAvatar link={{ titulo: "Gate Control", url: "https://centralos.empresa.com.br/", icone: "truck", cor: "azul" }} />
    );
    const box = container.firstElementChild as HTMLElement;
    expect(box.querySelector("svg.lucide-truck")).not.toBeNull();
    expect(box.style.backgroundColor).toBe("rgb(37, 99, 235)");
    expect(box.textContent).toBe("");
  });

  it("sem escolha (ou com ícone que não existe mais) mostra a inicial", () => {
    const { container } = render(
      <LinkAvatar link={{ titulo: "Gate Control", url: "https://centralos.empresa.com.br/", icone: "sumiu", cor: null }} />
    );
    const box = container.firstElementChild as HTMLElement;
    expect(box.querySelector("svg")).toBeNull();
    expect(box.textContent).toBe("G");
  });

  it("formulário ainda vazio mostra um ícone neutro, não um ponto de interrogação", () => {
    const { container } = render(<LinkAvatar link={{ titulo: "", url: "" }} size="sm" />);
    const box = container.firstElementChild as HTMLElement;
    expect(box.querySelector("svg")).not.toBeNull();
    expect(box.textContent).toBe("");
    expect(box.className).toContain("bg-muted text-muted-foreground");
    expect(box.style.backgroundColor).toBe("");
  });
});
