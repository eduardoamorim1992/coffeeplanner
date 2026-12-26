import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PushState } from "@/lib/notificationPush";

const push = vi.hoisted(() => ({
  state: { here: null, hereId: null, devices: [] } as unknown as PushState,
  phone: false,
  enablePush: vi.fn(),
  disablePush: vi.fn(),
  removeDevice: vi.fn(),
  testPush: vi.fn(),
}));
vi.mock("@/lib/notificationPush", () => ({ ...push, usePush: () => push.state, isPhone: () => push.phone }));
vi.mock("@/lib/teamDirectory", () => ({ useDirectory: () => ({ isAdmin: false }) }));
vi.mock("@/lib/organization", () => ({ useOrgContext: () => ({ context: null }) }));
vi.mock("@/lib/playNotificationChime", () => ({ playNotificationChime: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { NotificationSettings } from "./NotificationSettings";
import { EnableNotificationsCard } from "@/components/notifications/EnableNotificationsCard";
import { setNotificationUser } from "@/lib/notificationCenter";

const browser = { permission: "granted" as NotificationPermission, answer: "granted" as NotificationPermission };
class FakeNotification {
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
  Object.assign(browser, { permission: "granted", answer: "granted" });
  vi.stubGlobal("Notification", FakeNotification);
  push.phone = false;
  see(null);
  for (const f of [push.enablePush, push.disablePush, push.removeDevice, push.testPush, toast, toast.success, toast.error]) f.mockReset();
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
      "Os avisos chegam neste computador mesmo com o Coffe Planner fechado. Só o navegador precisa estar aberto."
    );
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
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(toast.success.mock.calls[0][1].description).toBe("Você será avisado mesmo com o sistema em segundo plano.");
    expect(await screen.findByText(/Com ele fechado, não chegam aqui/)).toBeInTheDocument();
    expect(button("Desativar")).toBeNull();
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
