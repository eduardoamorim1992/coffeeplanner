import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PushState } from "@/lib/notificationPush";

const push = vi.hoisted(() => ({
  state: { here: null, hereId: null, devices: [] } as unknown as PushState,
  phone: false,
  brave: false,
  enablePush: vi.fn(),
  disablePush: vi.fn(),
  removeDevice: vi.fn(),
  testPush: vi.fn(),
}));
vi.mock("@/lib/notificationPush", () => ({
  ...push,
  usePush: () => push.state,
  getPushState: () => push.state,
  isPhone: () => push.phone,
  isBrave: () => push.brave,
}));
const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("@/lib/teamDirectory", () => ({ useDirectory: () => ({ isAdmin: false }) }));
vi.mock("@/lib/organization", () => ({ useOrgContext: () => ({ context: null }) }));
vi.mock("@/lib/playNotificationChime", () => ({ playNotificationChime: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { NotificationSettings } from "./NotificationSettings";
import { EnableNotificationsCard } from "@/components/notifications/EnableNotificationsCard";
import { setNotificationUser, setPushMemo } from "@/lib/notificationCenter";

const browser = { permission: "granted" as NotificationPermission, answer: "granted" as NotificationPermission, shown: [] as unknown[] };
class FakeNotification {
  constructor(title: string, options?: NotificationOptions) {
    browser.shown.push([title, options?.body]);
  }
  static get permission() {
    return browser.permission;
  }
  static requestPermission = vi.fn(async () => (browser.permission = browser.answer));
}
const device = (id: string, aparelho: string) => ({
  id, aparelho, endpoint: `https://x/${id}`, som: true, ultimo_erro: null, created_at: "2026-12-20T15:00:00Z",
});
const see = (here: PushState["here"], devices: PushState["devices"] = [], hereId: string | null = null) =>
  (push.state = { here, hereId, devices });
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
  localStorage.clear();
  setNotificationUser(null);
  setNotificationUser("ana");
  Object.assign(browser, { permission: "granted", answer: "granted", shown: [] });
  vi.stubGlobal("Notification", FakeNotification);
  push.phone = push.brave = false;
  see(null);
  for (const f of [push.enablePush, push.disablePush, push.removeDevice, push.testPush, navigate, toast, toast.success, toast.error, toast.dismiss]) f.mockReset();
  push.enablePush.mockResolvedValue(true);
  push.testPush.mockResolvedValue(undefined);
  push.removeDevice.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("configurações de notificações", () => {
  it("quem já tinha permitido também precisa tocar em Ativar", async () => {
    see("invite");
    render(<NotificationSettings />);
    fireEvent.click(button("Ativar") as HTMLElement);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(push.enablePush).toHaveBeenCalled();
    expect(toast.success.mock.calls[0][1].description).toBe(
      "Os avisos chegam aqui mesmo com o Coffe Planner fechado. Só o navegador precisa estar aberto."
    );
    expect(toast).not.toHaveBeenCalled();
  });

  it("no celular, não fala em navegador aberto", async () => {
    push.phone = true;
    see("on", [device("aqui", "Chrome no Android")], "aqui");
    render(<NotificationSettings />);
    expect(screen.getByText("Os avisos chegam aqui mesmo com o Coffe Planner fechado.")).toBeInTheDocument();
  });

  it("não promete o que este aparelho não faz", async () => {
    Object.assign(browser, { permission: "default" });
    push.enablePush.mockResolvedValue(false);
    see("no");
    render(<NotificationSettings />);
    fireEvent.click(button("Ativar") as HTMLElement);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0]).toEqual([
      "Por enquanto, os avisos só chegam com o sistema aberto",
      { description: "Este navegador não recebe avisos com o Coffe Planner fechado." },
    ]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(await screen.findByText(/Com ele fechado, não chegam aqui/)).toBeInTheDocument();
    expect(screen.getByText("Só com o sistema aberto")).toBeInTheDocument();
    expect(screen.queryByText("Ativadas")).toBeNull();
    expect(button("Desativar")).toBeNull();
    expect(button("Tentar de novo")).toBeNull();
  });

  it("no Brave, avisa para escolher “para sempre” enquanto ele pergunta", async () => {
    Object.assign(browser, { permission: "default" });
    push.brave = true;
    toast.mockReturnValue("dica");
    let answer = () => {};
    FakeNotification.requestPermission.mockImplementationOnce(
      () => new Promise((ok) => (answer = () => ok((browser.permission = "granted"))))
    );
    see("invite");
    render(<NotificationSettings />);
    expect(screen.getByText(/Quando o Brave perguntar, escolha “para sempre” antes de permitir/)).toBeInTheDocument();

    fireEvent.click(button("Ativar") as HTMLElement);
    expect(toast).toHaveBeenCalledWith("Antes de permitir, escolha “para sempre”", expect.objectContaining({ duration: Infinity }));
    expect(toast.dismiss).not.toHaveBeenCalled();
    await act(async () => answer());
    expect(toast.dismiss).toHaveBeenCalledWith("dica");
    expect(toast.success.mock.calls[0][1].description).toMatch(/fechado, se você escolheu “para sempre” na pergunta do Brave\./);

    // Já permitido: o Brave não pergunta nada.
    toast.mockClear();
    fireEvent.click(button("Ativar") as HTMLElement);
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(toast).not.toHaveBeenCalled();
  });

  it("se o Brave esqueceu a permissão, explica por que é preciso ativar de novo", () => {
    Object.assign(browser, { permission: "default" });
    push.brave = true;
    setPushMemo({ choice: "on" });
    see("invite");
    const { unmount } = render(<NotificationSettings />);
    expect(screen.getByText(/^O Brave esqueceu a permissão deste aparelho/)).toBeInTheDocument();
    expect(button("Ativar")).toBeEnabled();
    unmount();

    push.brave = false;
    render(<NotificationSettings />);
    expect(screen.getByText("Ative para receber os avisos mesmo com o Coffe Planner fechado.")).toBeInTheDocument();
  });

  it("no Brave do computador, ensina a ligar a opção que falta", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    push.brave = true;
    push.enablePush.mockResolvedValue(false);
    see("failed");
    render(<NotificationSettings />);
    expect(screen.queryByText("Ativadas")).toBeNull();
    expect(screen.getByText("Só com o sistema aberto")).toBeInTheDocument();
    expect(screen.getByText("Use os serviços do Google para receber mensagens push")).toBeInTheDocument();
    fireEvent.click(button("Copiar brave://settings/privacy") as HTMLElement);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Endereço copiado. Cole na barra do navegador."));
    expect(writeText).toHaveBeenCalledWith("brave://settings/privacy");

    fireEvent.click(button("Tentar de novo") as HTMLElement);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(push.enablePush).toHaveBeenCalled();
    toast.mock.calls[0][1].action.onClick();
    expect(navigate).toHaveBeenCalledWith("/configuracoes?aba=notificacoes");
  });

  it.each([
    ["em outro navegador", false, false],
    ["no Brave do celular, que não tem essa opção", true, true],
  ])("recusado %s: sugere a internet, sem os passos do Brave", (_nome, brave, phone) => {
    Object.assign(push, { brave, phone });
    see("failed");
    render(<NotificationSettings />);
    expect(screen.getByText(/Confira a internet e tente de novo/)).toBeInTheDocument();
    expect(screen.queryByText(/mensagens push/)).toBeNull();
    expect(button("Tentar de novo")).toBeEnabled();
  });

  it("enquanto confere, não diz que ativou nem deixa testar", () => {
    render(<NotificationSettings />);
    expect(screen.getByText("Verificando…")).toBeInTheDocument();
    expect(screen.queryByText("Ativadas")).toBeNull();
    expect(button("Enviar teste")).toBeDisabled();
  });

  it("sem estar ativado, o teste avisa que fechado não chega", async () => {
    see("no");
    render(<NotificationSettings />);
    fireEvent.click(button("Enviar teste") as HTMLElement);
    await waitFor(() => expect(browser.shown).toHaveLength(1));
    expect(browser.shown[0]).toEqual([
      "Notificação de teste",
      "Com o Coffe Planner aberto, os avisos chegam assim. Com ele fechado, ainda não chegam neste aparelho.",
    ]);
    expect(push.testPush).not.toHaveBeenCalled();
  });

  it("bloqueado pelo navegador ou sem internet: explica e não diz que ativou", async () => {
    Object.assign(browser, { permission: "default", answer: "denied" });
    see("invite");
    const { unmount } = render(<NotificationSettings />);
    fireEvent.click(button("Ativar") as HTMLElement);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(push.enablePush).not.toHaveBeenCalled();
    expect(await screen.findByText("Bloqueadas pelo navegador")).toBeInTheDocument();
    expect(screen.getByText(/^Para liberar/)).toBeInTheDocument();
    expect(button("Ativar")).toBeNull();
    unmount();

    Object.assign(browser, { permission: "granted", answer: "granted" });
    push.enablePush.mockRejectedValue(new Error("Sem conexão"));
    render(<NotificationSettings />);
    fireEvent.click(button("Ativar") as HTMLElement);
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Não foi possível ativar as notificações", expect.anything()));
    expect(toast.success).not.toHaveBeenCalled();
    expect(button("Ativar")).toBeEnabled();
  });

  it("ativado: dá para testar e desativar aqui", async () => {
    see("on", [device("aqui", "Chrome no Windows")], "aqui");
    render(<NotificationSettings />);
    expect(screen.queryByText("Outros aparelhos")).toBeNull();
    fireEvent.click(button("Enviar teste") as HTMLElement);
    await waitFor(() => expect(push.testPush).toHaveBeenCalled());
    await act(async () => fireEvent.click(button("Desativar") as HTMLElement));
    expect(push.disablePush).toHaveBeenCalled();
  });

  it("teste que não saiu aparece como erro", async () => {
    push.testPush.mockRejectedValue(new Error("O aviso de teste não saiu."));
    see("on", [device("aqui", "Chrome no Windows")], "aqui");
    render(<NotificationSettings />);
    fireEvent.click(button("Enviar teste") as HTMLElement);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("O teste não saiu", { description: "O aviso de teste não saiu." }));
  });

  it("lista e remove os outros aparelhos, sem mostrar este", async () => {
    see("on", [device("aqui", "Chrome no Windows"), device("cel", "iPhone")], "aqui");
    render(<NotificationSettings />);
    const card = screen.getByText("Outros aparelhos").closest("section") as HTMLElement;
    expect(within(card).getByText("iPhone")).toBeInTheDocument();
    expect(within(card).getByText("Ativado em 20/12/2026")).toBeInTheDocument();
    expect(within(card).queryByText("Chrome no Windows")).toBeNull();
    fireEvent.click(button("Remover iPhone") as HTMLElement);
    await waitFor(() => expect(push.removeDevice).toHaveBeenCalledWith("cel"));
  });
});

describe("convite no Início", () => {
  const invite = () => screen.queryByRole("heading", { name: "Seja lembrado na hora certa" });

  it.each([
    ["ainda não decidiu", "invite", "granted", true],
    ["nunca foi perguntado, onde não dá para receber fechado", "no", "default", true],
    ["já ativou", "on", "granted", false],
    ["desativou de propósito", "off", "granted", false],
    ["não dá para receber fechado, mas já permitiu", "no", "granted", false],
    ["bloqueou no navegador", "no", "denied", false],
    ["acabou de bloquear", "invite", "denied", false],
  ] as const)("%s", (_nome, here, permission, appears) => {
    browser.permission = permission;
    see(here);
    render(<EnableNotificationsCard />);
    expect(Boolean(invite())).toBe(appears);
  });

  it("só promete o sistema fechado onde funciona, e respeita o Agora não", () => {
    see("invite");
    const { unmount } = render(<EnableNotificationsCard />);
    expect(screen.getByText(/os lembretes chegam mesmo com o Coffe Planner fechado/)).toBeInTheDocument();
    fireEvent.click(button("Agora não") as HTMLElement);
    expect(invite()).toBeNull();
    unmount();
    render(<EnableNotificationsCard />);
    expect(invite()).toBeNull();
  });
});
