/** Everything a visitor can choose, and how it travels in a link. */

export const METALS = {
  steel: { label: "Steel", colour: "#d6d9dc" },
  bronze: { label: "Bronze", colour: "#c98f5e" },
  black: { label: "Black steel", colour: "#3a3c40" },
} as const;

/** `wall` is the colour of the room around the watch, and of the page. `light` is the text on it. */
export const DIALS = {
  black: {
    label: "Black",
    dial: "#2a2c31",
    print: "#f3ecd9",
    wall: "#141517",
    /** Black metal needs something brighter than a black room to mirror. */
    mirrors: "#3b3e44",
    light: "#f4efe3",
    lacquer: true,
  },
  green: {
    label: "Forest",
    dial: "#0b5a41",
    print: "#f3ecd9",
    wall: "#24443a",
    light: "#f3ecd9",
    lacquer: true,
  },
  blue: {
    label: "Night blue",
    dial: "#143a86",
    print: "#eef1f6",
    wall: "#1f2e47",
    light: "#eaf0f8",
    lacquer: true,
  },
  copper: {
    label: "Copper",
    dial: "#c9754c",
    print: "#2a1710",
    wall: "#6e4433",
    light: "#fdeee3",
    lacquer: true,
  },
  grey: {
    label: "Slate",
    dial: "#6d737b",
    print: "#ffffff",
    wall: "#3c4249",
    light: "#f4f5f6",
    lacquer: true,
  },
  ivory: {
    label: "Ivory",
    dial: "#efe6d2",
    print: "#2a2620",
    wall: "#635c4f",
    light: "#fbf6ea",
    lacquer: false,
  },
} as const;

export const MARKS = {
  bars: { label: "Bars", sample: "I I I" },
  latin: { label: "Numbers", sample: "1 2 3" },
  urdu: { label: "Urdu numbers", sample: "۱ ۲ ۳" },
} as const;

export const STRAPS = {
  tan: { label: "Tan", leather: "#7d4a2a", thread: "#e8d9bd" },
  black: { label: "Black", leather: "#1c1b1c", thread: "#5c5a58" },
  brown: { label: "Dark brown", leather: "#46291a", thread: "#c9a77c" },
  navy: { label: "Navy", leather: "#1d2b45", thread: "#d8d3c6" },
  sand: { label: "Sand", leather: "#b79c78", thread: "#f4ecdc" },
} as const;

export type Options = {
  metal: keyof typeof METALS;
  dial: keyof typeof DIALS;
  marks: keyof typeof MARKS;
  strap: keyof typeof STRAPS;
  name: string;
};

export const NAME_LENGTH = 18;

export const START: Options = {
  metal: "black",
  dial: "black",
  marks: "bars",
  strap: "black",
  name: "",
};

/** The first watch used to be green. Links from then leave out what was like it. */
const BEFORE: Options = {
  metal: "steel",
  dial: "green",
  marks: "bars",
  strap: "tan",
  name: "",
};

const TABLES = { metal: METALS, dial: DIALS, marks: MARKS, strap: STRAPS };
/** Short names, so that the link stays short. */
const KEYS = {
  metal: "case",
  dial: "dial",
  marks: "hours",
  strap: "strap",
} as const;

/** Cuts a name to its length without breaking a letter in two. */
export function cutName(name: string) {
  const letters = Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
      name.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " "),
    ),
    (s) => s.segment,
  );
  return letters.slice(0, NAME_LENGTH).join("");
}

const PARTS = ["metal", "dial", "marks", "strap"] as const;

/** The first watch needs no link of its own. All others say what they are made of. */
export function toQuery(options: Options) {
  const name = options.name.trim();
  if (!name && PARTS.every((part) => options[part] === START[part])) return "";
  const query = new URLSearchParams();
  for (const part of PARTS) query.set(KEYS[part], options[part]);
  if (name) query.set("name", name);
  return `?${query}`;
}

/** Reads a link. Anything unknown is left out. */
export function fromQuery(text: string): Options {
  const query = new URLSearchParams(text);
  const isKnown = (part: keyof typeof TABLES) =>
    Object.hasOwn(TABLES[part], query.get(KEYS[part]) ?? "");
  const isWatch = Boolean(query.get("name")?.trim()) || PARTS.some(isKnown);
  const rest = isWatch ? BEFORE : START;
  const pick = <P extends keyof typeof TABLES>(part: P) =>
    (isKnown(part) ? query.get(KEYS[part]) : rest[part]) as Options[P];
  return {
    metal: pick("metal"),
    dial: pick("dial"),
    marks: pick("marks"),
    strap: pick("strap"),
    name: cutName(query.get("name") ?? "").trim(),
  };
}
