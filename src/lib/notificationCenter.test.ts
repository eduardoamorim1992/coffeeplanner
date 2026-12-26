import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PREFS,
  addNotification,
  addSnooze,
  clearNotifications,
  getNotifications,
  getPrefs,
  markAllRead,
  markDelivered,
  markRead,
  markSeen,
  notificationSnapshot,
  removeNotification,
  resolveNotifications,
  restoreNotifications,
  setNotificationUser,
  setPrefs,
  sinceMark,
  dropSnoozes,
  dueSnoozes,
  unreadCount,
  unseenCount,
  wasDelivered,
} from "./notificationCenter";

const DAY = 86_400_000;

beforeEach(() => {
  localStorage.clear();
  setNotificationUser(null);
  setNotificationUser("ana");
});

describe("histórico", () => {
  it("adiciona no topo como não lida", () => {
    addNotification({ kind: "reminder", title: "Reunião" });
    addNotification({ kind: "share", title: "Pedido" });
    const items = getNotifications();
    expect(items.map((n) => n.title)).toEqual(["Pedido", "Reunião"]);
    expect(unreadCount(items)).toBe(2);
  });

  it("lê uma, lê todas, remove e limpa com volta", () => {
    const a = addNotification({ kind: "system", title: "a" }, 1000);
    const b = addNotification({ kind: "system", title: "b" }, 2000);
    markRead(a.id);
    expect(unreadCount()).toBe(1);
    markAllRead();
    expect(unreadCount()).toBe(0);
    removeNotification(b.id);
    expect(getNotifications().map((n) => n.title)).toEqual(["a"]);

    const removed = clearNotifications();
    expect(getNotifications()).toEqual([]);
    addNotification({ kind: "system", title: "c" }, 3000);
    restoreNotifications(removed);
    expect(getNotifications().map((n) => n.title)).toEqual(["c", "a"]);
  });

  it("guarda só os mais novos", () => {
    for (let i = 0; i < 80; i++) addNotification({ kind: "system", title: `n${i}` });
    expect(getNotifications()).toHaveLength(60);
    expect(getNotifications()[0].title).toBe("n79");
  });

  it("um aviso por atividade: o lembrete adiado substitui o anterior", () => {
    const action = { type: "task" as const, id: "t1", date: "2026-12-23", time: "09:00", title: "Reunião" };
    addNotification({ kind: "reminder", title: "Reunião", body: "Em 10 min", action });
    addNotification({ kind: "reminder", title: "Outra", action: { ...action, id: "t2" } });
    addNotification({ kind: "reminder", title: "Reunião", body: "Lembrete adiado", action });
    expect(getNotifications().map((n) => [n.title, n.body])).toEqual([
      ["Reunião", "Lembrete adiado"],
      ["Outra", undefined],
    ]);
  });

  it("resolver marca a situação e dá como lido; desfazer tira a situação", () => {
    addNotification({
      kind: "reminder",
      title: "Reunião",
      action: { type: "task", id: "t1", date: "2026-12-23", time: "09:00", title: "Reunião" },
    });
    resolveNotifications({ type: "task", id: "t1" }, "snoozed", "09:10");
    expect(getNotifications()[0]).toMatchObject({ status: "snoozed", statusNote: "09:10", read: true });
    resolveNotifications({ type: "task", id: "t1" }, undefined);
    expect(getNotifications()[0].status).toBeUndefined();
  });

  it("o número do sino zera ao abrir, mas o que não foi lido continua marcado", () => {
    addNotification({ kind: "system", title: "a" }, 1000);
    expect(unseenCount()).toBe(1);
    markSeen(1500);
    expect(unseenCount()).toBe(0);
    expect(unreadCount()).toBe(1);
    addNotification({ kind: "system", title: "b" }, 2000);
    expect(unseenCount()).toBe(1);
  });

  it("tolera dado corrompido no armazenamento", () => {
    localStorage.setItem("notif:v2:ana:feed", "{quebrado");
    localStorage.setItem("notif:v2:ana:prefs", "{quebrado");
    expect(getNotifications()).toEqual([]);
    expect(getPrefs()).toEqual(DEFAULT_PREFS);
  });
});

describe("cada pessoa vê só o que é dela", () => {
  it("outra conta no mesmo computador começa vazia e com os próprios ajustes", () => {
    addNotification({ kind: "system", title: "da Ana" });
    setPrefs({ leadMin: 30 });
    setNotificationUser("bruno");
    expect(getNotifications()).toEqual([]);
    expect(getPrefs().leadMin).toBe(10);
    setNotificationUser("ana");
    expect(getNotifications()[0].title).toBe("da Ana");
    expect(getPrefs().leadMin).toBe(30);
  });

  it("sem ninguém logado não lê nem grava", () => {
    setNotificationUser(null);
    addNotification({ kind: "system", title: "x" });
    setPrefs({ sound: false });
    expect(getNotifications()).toEqual([]);
    expect(getPrefs().sound).toBe(true);
    expect(localStorage.length).toBe(0);
  });

  it("aproveita os ajustes da versão antiga e descarta o histórico sem dono", () => {
    localStorage.setItem("notif:prefs:v1", JSON.stringify({ leadMin: 30, sound: false, shareRequests: true }));
    localStorage.setItem("notif:feed:v1", JSON.stringify([{ id: "1", kind: "system", title: "de quem?" }]));
    localStorage.setItem("notif:seen-shares:v1", JSON.stringify(["p1"]));
    localStorage.setItem("briefing:2026-12-23", "1");
    localStorage.setItem("reminded:2026-12-23", "[]");
    setNotificationUser("carla");
    expect(getPrefs()).toEqual({ ...DEFAULT_PREFS, leadMin: 30, sound: false });
    expect(getNotifications()).toEqual([]);
    expect(wasDelivered("share:p1")).toBe(true);
    expect(wasDelivered("briefing:2026-12-23")).toBe(true);
    for (const k of ["notif:prefs:v1", "notif:feed:v1", "notif:seen-shares:v1", "briefing:2026-12-23", "reminded:2026-12-23"]) {
      expect(localStorage.getItem(k)).toBeNull();
    }
  });
});

describe("preferências", () => {
  it("tem padrões e salva alterações parciais", () => {
    expect(getPrefs()).toEqual(DEFAULT_PREFS);
    setPrefs({ leadMin: 0, quiet: true });
    expect(getPrefs()).toEqual({ ...DEFAULT_PREFS, leadMin: 0, quiet: true });
  });

  it("troca valor inválido pelo padrão", () => {
    localStorage.setItem(
      "notif:v2:ana:prefs",
      JSON.stringify({ leadMin: 7, wrapUpTime: "25:00", quietFrom: "", sound: "sim", mutedUntil: "x" })
    );
    expect(getPrefs()).toEqual(DEFAULT_PREFS);
  });
});

describe("o que já foi avisado", () => {
  it("lembra por dois meses", () => {
    const now = Date.now();
    markDelivered("velho", now - 61 * DAY);
    markDelivered(["a", "b"], now);
    expect(wasDelivered("a")).toBe(true);
    expect(wasDelivered("b")).toBe(true);
    expect(wasDelivered("velho")).toBe(false);
  });

  it("o marco inicial de um assunto não muda nem vence", () => {
    const first = sinceMark("team", 1000);
    expect(first).toBe(1000);
    markDelivered("x", 1000 + 90 * DAY);
    expect(sinceMark("team", 5000)).toBe(1000);
  });
});

describe("adiados", () => {
  it("devolve só os vencidos, uma vez, e um por atividade", () => {
    const s = { date: "2026-12-23", time: "09:00", title: "x" };
    addSnooze({ ...s, taskId: "t1", at: 100 });
    addSnooze({ ...s, taskId: "t1", at: 200 });
    addSnooze({ ...s, taskId: "t2", at: 900 });
    expect(dueSnoozes(150)).toEqual([]);
    expect(dueSnoozes(300).map((x) => x.taskId)).toEqual(["t1"]);
    dropSnoozes(dueSnoozes(300));
    expect(dueSnoozes(300)).toEqual([]);
    expect(dueSnoozes(900).map((x) => x.taskId)).toEqual(["t2"]);
    // Adiou de novo enquanto o aviso saía: o novo horário continua valendo.
    dropSnoozes([{ taskId: "t2", at: 100 }]);
    expect(dueSnoozes(900).map((x) => x.taskId)).toEqual(["t2"]);
  });
});

it("o retrato só muda quando algo muda", () => {
  addNotification({ kind: "system", title: "a" });
  const one = notificationSnapshot();
  expect(notificationSnapshot()).toBe(one);
  setPrefs({ sound: false });
  expect(notificationSnapshot()).not.toBe(one);
});
