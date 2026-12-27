import { describe, expect, it } from "vitest";
import {
  cutName,
  fromQuery,
  NAME_LENGTH,
  type Options,
  START,
  toQuery,
} from "@/lib/options";

describe("the link to a watch", () => {
  it("is empty for the first watch", () => {
    expect(toQuery(START)).toBe("");
    expect(fromQuery("")).toEqual(START);
  });

  it.each<Options>([
    {
      metal: "bronze",
      dial: "copper",
      marks: "latin",
      strap: "brown",
      name: "Sarah",
    },
    {
      metal: "black",
      dial: "grey",
      marks: "urdu",
      strap: "black",
      name: "حماد",
    },
    { ...START, name: "Tom & Jo? 100% #1" },
  ])("brings back the same watch: $name", (options) => {
    expect(fromQuery(toQuery(options))).toEqual(options);
  });

  it("still opens links from when the first watch was green", () => {
    const green = {
      metal: "steel",
      dial: "green",
      marks: "bars",
      strap: "tan",
    };
    expect(fromQuery("?name=Sarah")).toEqual({ ...green, name: "Sarah" });
    expect(fromQuery("?dial=blue")).toEqual({
      ...green,
      dial: "blue",
      name: "",
    });
  });

  it("ignores what it doesn't know", () => {
    const query = "?case=gold&dial=__proto__&hours=constructor&strap=&other=1";
    expect(fromQuery(query)).toEqual(START);
  });
});

describe("the name on the dial", () => {
  it("is cut to a length that fits", () => {
    expect(cutName("x".repeat(50))).toHaveLength(NAME_LENGTH);
  });

  it("never cuts a letter in two", () => {
    const family = "👨‍👩‍👧";
    expect(cutName(family.repeat(30))).toBe(family.repeat(NAME_LENGTH));
  });

  it("stays on one line", () => {
    expect(cutName("For\nDad")).toBe("For Dad");
    expect(fromQuery("?name=%20%20").name).toBe("");
  });
});
