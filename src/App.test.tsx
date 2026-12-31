import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/components/notifications/NotificationEngine", () => ({ NotificationEngine: () => null }));
vi.mock("@/components/village/VillageNews", () => ({ VillageNews: () => null }));
vi.mock("@/components/PwaInstallPrompt", () => ({ PwaInstallPrompt: () => null }));
vi.mock("@/pages/Landing", () => ({ default: () => null }));
vi.mock("@/pages/Login", () => ({ default: () => null }));
const stop = vi.hoisted(() => vi.fn());
const watchSession = vi.hoisted(() => vi.fn(() => stop));
vi.mock("@/lib/sessionWatch", () => ({ watchSession }));

import App from "./App";

it("acompanha a conta em qualquer tela, do começo ao fim", () => {
  const { unmount } = render(<App />);
  expect(watchSession).toHaveBeenCalledTimes(1);
  expect(stop).not.toHaveBeenCalled();
  unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});
