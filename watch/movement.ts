import data from "./movement.json";

/**
 * The movement as pure maths: give it a time and it tells you the angle of
 * every wheel. Nothing is animated by hand. All wheels follow the escape
 * wheel through their real numbers of teeth, so if one number were wrong,
 * the hands would show the wrong time.
 *
 * Angles are in degrees, counter-clockwise when you look at the dial.
 */
export type Angles = {
  balance: number;
  fork: number;
  escape: number;
  fourth: number;
  third: number;
  centre: number;
  barrel: number;
  seconds: number;
  minuteWheel: number;
  hour: number;
};

/** The balance swings 4 times a second, and every swing lets the wheel go twice. */
export const BEATS_PER_SECOND = 8;
/** How far the balance turns to each side. */
export const AMPLITUDE = 235;

const DAY = 24 * 60 * 60;
const TOOTH = 360 / data.escapeTeeth;
const { swing: SWING, pin: PIN, distance: DISTANCE } = data.fork;
const [FIRST, SECOND] = data.release;
/** Turn of the escape wheel after the first of two beats. The second one completes the tooth. */
const HALF_WAY = FIRST[FIRST.length - 1];

const ratio = (pair: keyof typeof data.teeth) =>
  data.teeth[pair][1] / data.teeth[pair][0];

/** The ruby pin on the balance pushes the fork while it is inside its notch. */
export function forkAt(balance: number) {
  const a = (balance * Math.PI) / 180;
  if (Math.abs(balance) > 60) return -Math.sign(balance) * SWING;
  const pushed = Math.atan2(PIN * Math.sin(a), DISTANCE - PIN * Math.cos(a));
  const angle = (pushed * 180) / Math.PI;
  const inside = Math.abs(balance) < 24.5;
  return -(inside ? angle : Math.sign(balance) * SWING);
}

/** Reads the table that model/escapement.py found with the real outlines. */
function released(fork: number, second: boolean) {
  const table = second ? SECOND : FIRST;
  const way = second ? -1 : 1;
  const at = ((SWING - way * fork) / (2 * SWING)) * (table.length - 1);
  const i = Math.min(Math.max(Math.floor(at), 0), table.length - 2);
  const part = Math.min(Math.max(at - i, 0), 1);
  return table[i] + (table[i + 1] - table[i]) * part;
}

export function movementAt(secondsToday: number): Angles {
  const beats = (((secondsToday % DAY) + DAY) % DAY) * BEATS_PER_SECOND;
  const balance = AMPLITUDE * Math.sin(Math.PI * beats);
  const fork = forkAt(balance);

  const beat = Math.round(beats);
  const second = beat % 2 !== 0;
  const escape =
    Math.floor(beat / 2) * TOOTH +
    (second ? HALF_WAY : 0) +
    released(fork, second);

  const fourth = -escape * ratio("fourth-escape");
  const third = -fourth * ratio("third-fourth");
  const centre = -third * ratio("centre-third");
  const barrel = -centre * ratio("barrel-centre");
  const seconds = -third / ratio("third-seconds");
  const minuteWheel = -centre * ratio("cannon-minute");
  const hour = -minuteWheel * ratio("minute-hour");

  return {
    balance,
    fork,
    escape,
    fourth,
    third,
    centre,
    barrel,
    seconds,
    minuteWheel,
    hour,
  };
}

/** Seconds since midnight on the visitor's own clock. */
export function secondsToday(now: Date) {
  return (
    now.getHours() * 3600 +
    now.getMinutes() * 60 +
    now.getSeconds() +
    now.getMilliseconds() / 1000
  );
}
