import { readFile } from "node:fs/promises";
import { Mesh, type MeshPhysicalMaterial } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { START } from "@/lib/options";
import { Watch } from "@/watch/watch";

/** The names of all materials that the watch is drawn with, part by part. */
function looks(watch: Watch) {
  const list: string[] = [];
  watch.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const material = o.material as MeshPhysicalMaterial | undefined;
    list.push(`${o.parent?.name}: ${material ? material.name : "nothing"}`);
  });
  return list;
}

describe("the watch", () => {
  let watch: Watch;

  beforeAll(async () => {
    const file = await readFile("public/watch.glb.gz");
    vi.stubGlobal("fetch", async () => new Response(file));
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => null }),
    });
    watch = await Watch.load("watch.glb.gz");
    watch.wear({ ...START, name: "Sarah" });
  });

  it("lights up one wheel and nothing else", () => {
    const before = looks(watch);
    watch.light("fourth");
    const changed = looks(watch).filter((look, i) => look !== before[i]);
    expect(changed.length).toBeGreaterThan(0);
    for (const look of changed) expect(look).toMatch(/^fourth: .+-lit$/);
  });

  it("looks as before when no wheel is lit any more, with a name on the dial", () => {
    watch.light(null);
    const before = looks(watch);
    watch.light("balance");
    watch.light(null);
    expect(looks(watch)).toEqual(before);
    expect(before.filter((look) => look.endsWith("nothing"))).toEqual([]);
  });
});
