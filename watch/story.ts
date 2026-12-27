import type { Frame, Shot } from "./stage";

/** The page tells its story in these steps, from top to bottom. */
export const STEPS = [
  "start",
  "apart",
  "wheels",
  "tick",
  "back",
  "design",
  "end",
] as const;
export type Step = (typeof STEPS)[number];

export type Scene = { shot: Shot; frame: Frame };
export type Layout = "wide" | "tall";

const shot = (
  turn: Shot["turn"],
  focus: Shot["focus"],
  size: Shot["size"],
  apart = 0,
  bare = 0,
): Shot => ({ turn, focus, size, apart, bare });

const frame = (
  left: number,
  top: number,
  right: number,
  bottom: number,
): Frame => ({
  left,
  top,
  right,
  bottom,
});

/** Where the watch stands in every step: beside the text on a wide screen, above it on a phone. */
export const STORY: Record<Step, Record<Layout, Scene>> = {
  start: {
    wide: {
      shot: shot([-19, -25, 7], [0, 0, -2], [50, 47]),
      frame: frame(0.42, 0.02, 0.99, 0.98),
    },
    tall: {
      shot: shot([-19, -25, 7], [0, 0, -2], [43, 47]),
      frame: frame(0, 0.04, 1, 0.6),
    },
  },
  apart: {
    wide: {
      shot: shot([-16, -53, -8], [0, 0, -4.5], [131, 74], 1),
      frame: frame(0.02, 0.09, 0.98, 0.88),
    },
    tall: {
      shot: shot([-62, -14, 0], [-1, 0, -5], [54, 126], 1),
      frame: frame(0.0, 0.25, 0.68, 0.99),
    },
  },
  wheels: {
    wide: {
      shot: shot([-12, 14, 0], [0, -0.6, -3], [35, 33], 0, 1),
      frame: frame(0.44, 0.06, 0.98, 0.94),
    },
    tall: {
      shot: shot([-12, 10, 0], [0, -0.6, -3], [30, 31], 0, 1),
      frame: frame(0, 0.07, 1, 0.47),
    },
  },
  tick: {
    wide: {
      shot: shot([-26, -10, 5], [-3.0, -6.2, -2.4], [14.2, 11.4], 0, 0.5),
      frame: frame(0.44, 0, 1, 1),
    },
    tall: {
      shot: shot([-26, -10, 5], [-3.3, -6.3, -2.4], [12.4, 10], 0, 0.5),
      frame: frame(0, 0.02, 1, 0.54),
    },
  },
  back: {
    wide: {
      shot: shot([-14, 158, -4], [0, 0, -4], [47, 44]),
      frame: frame(0.02, 0.05, 0.56, 0.95),
    },
    tall: {
      shot: shot([-14, 164, -4], [0, 0, -4], [42, 44]),
      frame: frame(0, 0.05, 1, 0.55),
    },
  },
  design: {
    wide: {
      shot: shot([-17, -20, 4], [0.8, 0, -2], [54, 57]),
      frame: frame(0.02, 0.05, 0.6, 0.97),
    },
    tall: {
      shot: shot([-17, -20, 4], [0.8, 0, -2], [49, 46]),
      frame: frame(0, 0.01, 1, 0.44),
    },
  },
  end: {
    wide: {
      shot: shot([-54, -14, 18], [0, 1, 0], [41, 26]),
      frame: frame(0.1, 0.5, 0.9, 1.12),
    },
    tall: {
      shot: shot([-52, -14, 18], [0, 1, 0], [38, 28]),
      frame: frame(-0.05, 0.6, 1.05, 1.05),
    },
  },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAll = <T extends number[]>(a: T, b: T, t: number) =>
  a.map((v, i) => mix(v, b[i], t)) as T;

const ease = (t: number, from: number, to: number) => {
  const x = Math.min(Math.max((t - from) / (to - from), 0), 1);
  return x * x * (3 - 2 * x);
};

/** Between two steps: first the watch closes, then it moves, then it opens again. */
export function between(a: Scene, b: Scene, t: number): Scene {
  const move = ease(t, 0.12, 0.88);
  const opening = b.shot.apart > a.shot.apart || b.shot.bare > a.shot.bare;
  const open = opening ? ease(t, 0.3, 0.95) : ease(t, 0.05, 0.7);
  return {
    shot: {
      turn: mixAll(a.shot.turn, b.shot.turn, move),
      focus: mixAll(a.shot.focus, b.shot.focus, move),
      // sizes are mixed as powers, so that the camera zooms evenly
      size: [
        Math.exp(mix(Math.log(a.shot.size[0]), Math.log(b.shot.size[0]), move)),
        Math.exp(mix(Math.log(a.shot.size[1]), Math.log(b.shot.size[1]), move)),
      ],
      apart: mix(a.shot.apart, b.shot.apart, open),
      bare: mix(a.shot.bare, b.shot.bare, open),
    },
    frame: {
      left: mix(a.frame.left, b.frame.left, move),
      top: mix(a.frame.top, b.frame.top, move),
      right: mix(a.frame.right, b.frame.right, move),
      bottom: mix(a.frame.bottom, b.frame.bottom, move),
    },
  };
}

/** The scene at a place in the story: 0 is the first step, 1.5 is half way from the second to the third. */
export function sceneAt(place: number, layout: Layout): Scene {
  const at = Math.min(Math.max(place, 0), STEPS.length - 1);
  const i = Math.min(Math.floor(at), STEPS.length - 2);
  return between(STORY[STEPS[i]][layout], STORY[STEPS[i + 1]][layout], at - i);
}
