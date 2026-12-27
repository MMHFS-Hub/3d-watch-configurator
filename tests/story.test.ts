import { describe, expect, it } from "vitest";
import { type Layout, sceneAt, STEPS, STORY } from "@/watch/story";

const numbers = ({ shot, frame }: ReturnType<typeof sceneAt>) => [
  ...shot.turn,
  ...shot.focus,
  ...shot.size,
  shot.apart * 50,
  shot.bare * 50,
  ...Object.values(frame).map((v) => v * 100),
];

describe.each<Layout>(["wide", "tall"])(
  "the story on a %s screen",
  (layout) => {
    it("stands still at every step", () => {
      STEPS.forEach((step, i) => {
        const scene = numbers(sceneAt(i, layout));
        numbers(STORY[step][layout]).forEach((v, k) =>
          expect(scene[k]).toBeCloseTo(v, 6),
        );
      });
    });

    it("never jumps while you scroll", () => {
      let before = numbers(sceneAt(0, layout));
      for (let place = 0.005; place < STEPS.length - 1; place += 0.005) {
        const now = numbers(sceneAt(place, layout));
        now.forEach((v, k) => expect(Math.abs(v - before[k])).toBeLessThan(4));
        before = now;
      }
    });

    it("stays inside its first and last step", () => {
      expect(sceneAt(-3, layout)).toEqual(sceneAt(0, layout));
      expect(sceneAt(99, layout)).toEqual(sceneAt(STEPS.length - 1, layout));
    });
  },
);
