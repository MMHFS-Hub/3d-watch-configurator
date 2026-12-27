import { describe, expect, it } from "vitest";
import data from "@/watch/movement.json";
import {
  AMPLITUDE,
  BEATS_PER_SECOND,
  forkAt,
  movementAt,
  secondsToday,
} from "@/watch/movement";

const clock = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s;
/** The hands turn clockwise, so their angles are negative. */
const hand = (degrees: number) => ((-degrees % 360) + 360) % 360;
/** The shortest way between two angles. */
const apart = (a: number, b: number) =>
  Math.abs(((((a - b + 180) % 360) + 360) % 360) - 180);

describe("the hands", () => {
  it.each([
    [0, 0, 0],
    [3, 0, 0],
    [10, 8, 30],
    [12, 33, 0],
    [18, 45, 12],
    [23, 59, 59],
  ])("show %i:%i:%i", (h, m, s) => {
    const at = movementAt(clock(h, m, s));
    // the hand for the seconds moves in steps of one beat: 0.75 degrees
    expect(apart(hand(at.seconds), s * 6)).toBeLessThan(0.76);
    expect(apart(hand(at.centre), (m + s / 60) * 6)).toBeLessThan(0.02);
    expect(apart(hand(at.hour), (h + m / 60 + s / 3600) * 30)).toBeLessThan(
      0.02,
    );
  });

  it("go on at midnight without a jump", () => {
    const before = movementAt(clock(24, 0) - 0.05);
    const after = movementAt(clock(24, 0) + 0.05);
    for (const wheel of [
      "seconds",
      "centre",
      "hour",
      "escape",
      "barrel",
    ] as const) {
      expect(apart(before[wheel], after[wheel])).toBeLessThan(10);
    }
  });
});

describe("the wheels", () => {
  const turns = (
    wheel: "escape" | "fourth" | "third" | "centre" | "barrel",
    seconds: number,
  ) =>
    Math.abs(
      movementAt(clock(1, 0) + seconds)[wheel] - movementAt(clock(1, 0))[wheel],
    ) / 360;

  it.each([
    ["escape", 5],
    ["fourth", 60],
    ["third", 450],
    ["centre", 3600],
    ["barrel", 8 * 3600],
  ] as const)("the %s wheel turns once in %i seconds", (wheel, seconds) => {
    expect(turns(wheel, seconds)).toBeCloseTo(1, 6);
  });

  it("neighbours turn in opposite directions", () => {
    const { escape, fourth, third, centre, barrel } = movementAt(clock(9, 0));
    const signs = [escape, fourth, third, centre, barrel].map(Math.sign);
    expect(signs).toEqual([1, -1, 1, -1, 1]);
  });
});

describe("the ticking", () => {
  it("lets the escape wheel go by one tooth in two beats", () => {
    const [first, second] = data.release.map((table) => table.at(-1)!);
    expect(first + second).toBeCloseTo(360 / data.escapeTeeth, 1);
  });

  it("only moves the wheel while the balance passes the middle", () => {
    const quarter = 0.25 / BEATS_PER_SECOND;
    const a = movementAt(clock(7, 0) + quarter).escape;
    const b = movementAt(clock(7, 0) + 3 * quarter).escape;
    const c = movementAt(clock(7, 0) + 5 * quarter).escape;
    expect(b).toBe(a);
    expect(c).toBeGreaterThan(b + 8);
  });

  it("pushes the fork from side to side", () => {
    expect(forkAt(-AMPLITUDE)).toBe(data.fork.swing);
    expect(forkAt(0)).toBeCloseTo(0);
    expect(forkAt(AMPLITUDE)).toBe(-data.fork.swing);
    for (let a = -30; a < 30; a += 0.5) {
      expect(forkAt(a)).toBeGreaterThanOrEqual(forkAt(a + 0.5));
    }
  });
});

it("reads the visitor's own clock", () => {
  expect(secondsToday(new Date(2026, 0, 5, 14, 30, 15, 500))).toBe(
    clock(14, 30) + 15.5,
  );
});
