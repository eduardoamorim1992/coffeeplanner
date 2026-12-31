import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useListMotion } from "./useListMotion";

const ROW = 40;
const animate = vi.fn();
const matchMedia = window.matchMedia;

function List({ ids, moved = [], scene }: { ids: string[]; moved?: string[]; scene?: string }) {
  const ref = useListMotion<HTMLUListElement>(ids, new Set(moved), scene);
  return (
    <ul ref={ref}>
      {ids.map((id) => (
        <li key={id}>{id}</li>
      ))}
    </ul>
  );
}

/** Quem deslizou e de quantos pixels de distância veio. */
const slides = () =>
  animate.mock.instances.map((el, i) => [(el as unknown as HTMLElement).textContent, animate.mock.calls[i][0][0].transform]);

beforeEach(() => {
  vi.useFakeTimers();
  // O jsdom não calcula o layout: cada linha tem 40 px.
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * ROW;
    },
  });
  HTMLElement.prototype.animate = animate.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = matchMedia;
  Reflect.deleteProperty(HTMLElement.prototype, "offsetTop");
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

it("cada linha desliza do lugar antigo, e a lista não aceita toques até parar", () => {
  const { rerender } = render(<List ids={["a", "b", "c"]} />);
  expect(animate).not.toHaveBeenCalled();

  rerender(<List ids={["b", "c", "a"]} moved={["a"]} />);
  expect(slides()).toEqual([
    ["b", "translateY(40px)"],
    ["c", "translateY(40px)"],
    ["a", "translateY(-80px)"],
  ]);
  expect(screen.getByRole("list")).toHaveAttribute("data-settling");
  expect(screen.getByText("a")).toHaveAttribute("data-moved");
  expect(screen.getByText("b")).not.toHaveAttribute("data-moved");

  vi.runAllTimers();
  expect(screen.getByRole("list")).not.toHaveAttribute("data-settling");
  expect(screen.getByText("a")).not.toHaveAttribute("data-moved");
});

it("outro filtro ou outra página é outra lista: nada desliza", () => {
  const { rerender } = render(<List ids={["a", "b"]} scene="1" />);
  rerender(<List ids={["b", "a"]} scene="2" />);
  expect(animate).not.toHaveBeenCalled();
  expect(screen.getByRole("list")).not.toHaveAttribute("data-settling");
});

it("quem pede menos movimento não vê a linha deslizar, só onde ela parou", () => {
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce") })) as typeof window.matchMedia;
  const { rerender } = render(<List ids={["a", "b"]} />);
  rerender(<List ids={["b", "a"]} moved={["a"]} />);
  expect(animate).not.toHaveBeenCalled();
  expect(screen.getByText("a")).toHaveAttribute("data-moved");
  vi.advanceTimersByTime(1000);
  expect(screen.getByText("a")).toHaveAttribute("data-moved");
  vi.runAllTimers();
  expect(screen.getByText("a")).not.toHaveAttribute("data-moved");
});
