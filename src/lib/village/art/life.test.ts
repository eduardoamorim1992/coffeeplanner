import { describe, expect, it } from "vitest";
import { P, type Piece } from "./engine";
import { drive, reach, toKeyframes, walk } from "./life";

const car: Piece = { b: [6, 3, 0, 7.4, 3.7, 0.5], s: "<g/>" };
const offsets = (frames: Keyframe[]) => frames.map((k) => k.offset);

describe("movimentos da vila", () => {
  it("o carro atravessa a rua inteira e só aparece dentro dela", () => {
    const { move } = drive(car, "x", 1, { seconds: 10, every: 25, road: [0, 16] });
    expect(move.ms).toBe(25_000);
    expect(move.frames.map((q) => q.o)).toEqual([0, 1, 1, 0, 0]);
    const [start, end] = [move.frames[0], move.frames[3]];
    expect([start.x, start.y]).toEqual(P(0.1 - 6, 0));
    expect(end.x).toBeCloseTo(P(16 - 0.1 - 1.4 - 6, 0)[0]);
    expect(end.at).toBeCloseTo(10 / 25);
  });

  it("no cruzamento, a mesma peça passa por dois trechos, e cada cópia só aparece no dela", () => {
    const { move } = drive(car, "x", 1, { seconds: 10, every: 25, road: [0, 16], cross: 8 });
    const [first, second] = move.path;
    expect(first.b.slice(0, 4)).toEqual([0, 3, 0, 8]);
    expect(second.b.slice(0, 4)).toEqual([8, 3, 0, 16]);
    const before = toKeyframes(move, [40, 30], [[0, first.until]]);
    const after = toKeyframes(move, [40, 30], [[first.until, 1]]);
    const seen = (frames: Keyframe[], at: number) => {
      const i = frames.findIndex((k) => k.offset >= at);
      return Math.max(+frames[i].opacity, +frames[Math.max(0, i - 1)].opacity);
    };
    expect(seen(before, first.until - 0.05)).toBe(1);
    expect(seen(before, first.until + 0.05)).toBe(0);
    expect(seen(after, first.until - 0.05)).toBe(0);
    expect(seen(after, first.until + 0.05)).toBe(1);
  });

  it("as distâncias vão em partes do tamanho da peça, para valer em qualquer tela", () => {
    const frames = toKeyframes({ ms: 1000, frames: [{ at: 0, x: 0, y: 0 }, { at: 1, x: 50, y: -15 }] }, [100, 30]);
    expect(offsets(frames)).toEqual([0, 1]);
    expect(frames[1].transform).toBe("translate(50%, -50%)");
    expect(frames[1].opacity).toBeUndefined();
  });

  it("quem passeia vai e volta sem sair da calçada", () => {
    const { move } = walk({ b: [6.9, 2.1, 0, 7.1, 2.3, 0.9], s: "<g/>" }, "y", 1, 6, 20);
    expect(move.swing).toBe(true);
    const [x0, , x1] = reach(move, [0, 0, 10, 10], [[0, 1]]);
    expect(x0).toBeCloseTo(P(0, 6 - 2.2)[0]);
    expect(x1).toBeCloseTo(P(0, 1 - 2.2)[0] + 10);
  });
});
