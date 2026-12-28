import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

import { DashboardChart } from "./DashboardChart";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("na virada do ano, dá para voltar ao ano passado", () => {
  vi.setSystemTime(new Date(2027, 0, 2, 12));
  render(<DashboardChart calendarData={{ "2026-12-10": [{ completed: true }] }} />);
  const years = [...(screen.getByLabelText("Ano") as HTMLSelectElement).options].map((o) => o.value);
  expect(years).toEqual(["2027", "2026"]);
});

it("o que ainda vai acontecer não conta como pendência", () => {
  vi.setSystemTime(new Date(2027, 0, 6, 12));
  render(
    <DashboardChart
      calendarData={{ "2027-01-05": [{ completed: true }, { completed: false }], "2027-01-20": [{ completed: false }] }}
    />
  );
  expect(screen.getByText("50%")).toBeInTheDocument();
  expect(screen.getByText("1 ainda por vir")).toBeInTheDocument();
});
