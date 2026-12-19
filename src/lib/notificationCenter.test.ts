import { beforeEach, describe, expect, it } from "vitest";
import {
  addNotification,
  clearNotifications,
  getNotifications,
  getPrefs,
  markAllRead,
  setPrefs,
  unreadCount,
} from "./notificationCenter";

beforeEach(() => localStorage.clear());

describe("histórico de notificações", () => {
  it("adiciona no topo como não lida", () => {
    addNotification({ kind: "reminder", title: "Reunião" });
    addNotification({ kind: "share", title: "Pedido" });
    const items = getNotifications();
    expect(items.map((n) => n.title)).toEqual(["Pedido", "Reunião"]);
    expect(unreadCount(items)).toBe(2);
  });

  it("marca todas como lidas e limpa", () => {
    addNotification({ kind: "system", title: "Teste" });
    markAllRead();
    expect(unreadCount()).toBe(0);
    clearNotifications();
    expect(getNotifications()).toEqual([]);
  });

  it("guarda no máximo 50 itens", () => {
    for (let i = 0; i < 60; i++) addNotification({ kind: "system", title: `n${i}` });
    expect(getNotifications()).toHaveLength(50);
    expect(getNotifications()[0].title).toBe("n59");
  });

  it("tolera dado corrompido no armazenamento", () => {
    localStorage.setItem("notif:feed:v1", "{quebrado");
    expect(getNotifications()).toEqual([]);
  });
});

describe("preferências", () => {
  it("tem padrões e salva alterações parciais", () => {
    expect(getPrefs()).toEqual({ leadMin: 10, sound: true, shareRequests: true });
    setPrefs({ leadMin: 30 });
    expect(getPrefs()).toEqual({ leadMin: 30, sound: true, shareRequests: true });
  });
});
