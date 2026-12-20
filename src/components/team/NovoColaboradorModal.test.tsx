import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { onAuthStateChange: vi.fn(), getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "tok" } } }) },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const requestDirectoryRefresh = vi.fn();
vi.mock("@/lib/teamDirectory", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/teamDirectory")>();
  return { ...real, requestDirectoryRefresh: () => requestDirectoryRefresh() };
});

import { NovoColaboradorModal } from "./NovoColaboradorModal";

const fetchMock = vi.fn();

function abrir(props: Partial<Parameters<typeof NovoColaboradorModal>[0]> = {}) {
  return render(
    <NovoColaboradorModal open onClose={() => {}} myRole="gerente" pessoasNaEmpresa={2} mostrarCusto={false} {...props} />
  );
}

describe("NovoColaboradorModal", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    requestDirectoryRefresh.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("gerente só escolhe cargos abaixo do dele", () => {
    abrir();
    const opcoes = within(screen.getByLabelText("Cargo"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(opcoes).toHaveLength(4);
    expect(opcoes.join(" ")).not.toMatch(/gerente|diretor|admin/i);
  });

  it("mostra quanto a mensalidade sobe", () => {
    const { unmount } = abrir({ mostrarCusto: true, pessoasNaEmpresa: 4 });
    expect(screen.getByText(/soma R\$ 10,00 à mensalidade/i)).toBeInTheDocument();
    unmount();
    abrir({ mostrarCusto: true, pessoasNaEmpresa: 2 });
    expect(screen.getByText(/incluído no plano atual/i)).toBeInTheDocument();
  });

  it("valida o e-mail antes de chamar o servidor", async () => {
    abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ana Souza" } });
    fireEvent.change(screen.getByLabelText("E-mail de trabalho"), { target: { value: "ana" } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(await screen.findByText("Informe um e-mail válido.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cadastra com senha temporária e mostra o acesso para enviar", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, id: "x", senhaTemporaria: "Kp7m-Qx4R-9wTe" }) });
    abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ana Souza" } });
    fireEvent.change(screen.getByLabelText("E-mail de trabalho"), { target: { value: " Ana@Empresa.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));

    expect(await screen.findByText("Kp7m-Qx4R-9wTe")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/create-user");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({
      nome: "Ana Souza",
      email: "ana@empresa.com",
      role: "assistente",
      senhaTemporaria: true,
      acompanhar: true,
    });
    expect(requestDirectoryRefresh).toHaveBeenCalled();
    const whatsapp = screen.getByRole("link", { name: /enviar no whatsapp/i });
    expect(whatsapp.getAttribute("href")).toContain("Kp7m-Qx4R-9wTe");
    expect(screen.getByRole("button", { name: /copiar mensagem/i })).toBeInTheDocument();
  });

  it("mostra o erro do servidor", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Este e-mail já tem conta." }) });
    abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("E-mail de trabalho"), { target: { value: "ana@empresa.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    await waitFor(() => expect(screen.getByText("Este e-mail já tem conta.")).toBeInTheDocument());
  });
});
