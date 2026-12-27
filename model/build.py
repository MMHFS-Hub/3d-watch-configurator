"""Builds the watch and writes three files for the website:

    public/watch.glb.gz    every part, with the soft shadows already inside
    watch/movement.json    teeth, positions and the table for the ticking part
    watch/wordmark.json    the word on the dial, as a drawing for the page

Run it with:  python3 model/build.py
"""

import gzip
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh

import escapement
import layout
from parts import URDU, all_parts
from shapes import Mesh, letters, polygons, rings

HERE = Path(__file__).parent
ROOT = HERE.parent
RAYS = 64

# These parts turn, so a shadow on them must be the same all the way round.
TURNING = {
    "barrel",
    "centre",
    "third",
    "fourth",
    "escape",
    "balance",
    "hairspring",
    "third-back",
    "seconds-pinion",
    "cannon",
    "minute-wheel",
    "hour-wheel",
}
# Print, holes and thread lie on a part and leave no shadow either.
FLAT = {"hole", "print", "engraved", "stitch"}
# These parts move over others or can be swapped, so they leave no fixed shadow.
LOOSE = {
    "hand-hour",
    "hand-minute",
    "hand-second",
    "rotor",
    "marks-bars",
    "marks-latin",
    "marks-urdu",
    "crystal",
    "back-glass",
}


def directions(n):
    """Rays over half a ball, more of them near the middle (cosine weighted)."""
    i = np.arange(n) + 0.5
    r, a = np.sqrt(i / n), i * math.pi * (3 - math.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def scene_of(meshes):
    corners = np.concatenate([m.p[m.f] for m in meshes]).astype(np.float32)
    scene = rtcore_scene.EmbreeScene()
    TriangleMesh(scene, corners)
    return scene


def open_sky(mesh, scene):
    """For every point: how much of the light from outside can reach it (0 to 1)."""
    n = mesh.n
    helper = np.where(np.abs(n[:, :1]) < 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]])
    t = np.cross(helper, n)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    b = np.cross(n, t)
    start = (mesh.p + n * 0.012).astype(np.float32)
    hit = np.zeros(len(n))
    for d in directions(RAYS):
        ray = (t * d[0] + b * d[1] + n * d[2]).astype(np.float32)
        hit += scene.run(start, ray, query="OCCLUDED") >= 0
    return 1 - hit / RAYS


def round_average(mesh, value):
    """The same value for all points at the same distance from the middle."""
    r = np.round(np.hypot(mesh.p[:, 0], mesh.p[:, 1]) * 12)
    key = np.stack([r, np.round(mesh.p[:, 2] * 20), np.round(mesh.n[:, 2] * 2)], 1).astype(int)
    _, group = np.unique(key, axis=0, return_inverse=True)
    group = group.reshape(-1)
    return (np.bincount(group, value) / np.bincount(group))[group]


def write_glb(path, nodes):
    """A small glTF writer. nodes: [(name, position, {material: (mesh, shade)})]"""
    data, views, accessors, meshes, gl_nodes, materials = bytearray(), [], [], [], [], []

    def put(array, target, kind, extra=None):
        array = np.ascontiguousarray(array)
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=array.nbytes, target=target))
        data.extend(array.tobytes())
        data.extend(b"\0" * (-len(data) % 4))
        code = {np.dtype("float32"): 5126, np.dtype("uint32"): 5125}[array.dtype]
        count = len(array) if kind != "SCALAR" else array.size
        accessors.append(
            dict(bufferView=len(views) - 1, componentType=code, count=count, type=kind, **(extra or {}))
        )
        return len(accessors) - 1

    for name, at, by_material in nodes:
        primitives = []
        for material, (mesh, shade) in by_material.items():
            if material not in materials:
                materials.append(material)
            p = mesh.p.astype(np.float32)
            primitives.append(
                dict(
                    attributes=dict(
                        POSITION=put(p, 34962, "VEC3", dict(min=p.min(0).tolist(), max=p.max(0).tolist())),
                        NORMAL=put(mesh.n.astype(np.float32), 34962, "VEC3"),
                        _SHADE=put(shade.astype(np.float32), 34962, "VEC2"),
                    ),
                    indices=put(mesh.f.astype(np.uint32).reshape(-1), 34963, "SCALAR"),
                    material=materials.index(material),
                )
            )
        meshes.append(dict(name=name, primitives=primitives))
        gl_nodes.append(
            dict(
                name=name,
                mesh=len(meshes) - 1,
                translation=[float(v) for v in at],
                extras=dict(at=[float(at[0]), float(at[1])]),
            )
        )
    doc = dict(
        asset=dict(version="2.0", generator="model/build.py"),
        scene=0,
        scenes=[dict(nodes=list(range(len(gl_nodes))))],
        nodes=gl_nodes,
        meshes=meshes,
        materials=[dict(name=m) for m in materials],
        accessors=accessors,
        bufferViews=views,
        buffers=[dict(byteLength=len(data))],
    )
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(data)))
        f.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
        f.write(struct.pack("<II", len(data), 0x004E4942) + data)


def wordmark():
    """The word on the dial as an SVG path, for the page."""
    word = letters(URDU, "لمحہ", 100, "ur", True)
    x0, y0, x1, y1 = word.bounds
    d = "".join(
        "M" + "L".join(f"{x - x0:.1f} {y1 - y:.1f}" for x, y in r) + "Z"
        for g in polygons(word)
        for r in rings(g)
    )
    return dict(width=round(x1 - x0, 1), height=round(y1 - y0, 1), path=d)


def main():
    parts = [(p, {m: Mesh.join(ms).tidy() for m, ms in p.meshes.items()}) for p in all_parts()]
    fixed = scene_of(
        [m.moved(*p.at) for p, ms in parts if p.name not in LOOSE for k, m in ms.items() if k not in FLAT]
    )
    nodes, points, faces = [], 0, 0
    for p, ms in parts:
        alone = scene_of([m for k, m in ms.items() if k not in FLAT] or list(ms.values()))
        out = {}
        for material, mesh in ms.items():
            apart = open_sky(mesh, alone)
            together = np.minimum(apart, open_sky(mesh.moved(*p.at), fixed))
            if p.name in TURNING:
                apart, together = round_average(mesh, apart), round_average(mesh, together)
            out[material] = (mesh, np.stack([together, apart], 1))
            points, faces = points + len(mesh.p), faces + len(mesh.f)
        nodes.append((p.name, p.at, out))
    print(f"{len(nodes)} parts, {points} points, {faces} triangles")

    raw = ROOT / "public" / "watch-raw.glb"
    final = ROOT / "public" / "watch.glb"
    raw.parent.mkdir(exist_ok=True)
    write_glb(raw, nodes)
    if "--raw" not in sys.argv:
        subprocess.run(
            [
                "npx",
                "--yes",
                "@gltf-transform/cli@4.5.1",
                "meshopt",
                str(raw),
                str(final),
                "--level",
                "medium",
            ],
            cwd=ROOT,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        raw.unlink()
        # Most hosts do not compress .glb files, so the page unpacks it by itself.
        packed = ROOT / "public" / "watch.glb.gz"
        packed.write_bytes(gzip.compress(final.read_bytes(), 9, mtime=0))
        final.unlink()
        print(f"public/watch.glb.gz: {packed.stat().st_size / 1e6:.2f} MB")

    starts, tables = escapement.solve(129)
    movement = dict(
        at={k: [round(float(x), 5) for x in v] for k, v in layout.AT.items()},
        teeth={
            k: list(layout.PAIRS[k][:2])
            for k in (
                "barrel-centre",
                "centre-third",
                "third-fourth",
                "third-seconds",
                "fourth-escape",
                "cannon-minute",
                "minute-hour",
            )
        },
        escapeTeeth=layout.ESCAPE_TEETH,
        fork=dict(swing=escapement.SWING, pin=escapement.PIN, distance=layout.BALANCE_TO_FORK),
        release=[[round(float(x), 3) for x in t] for t in tables],
    )
    (ROOT / "watch").mkdir(exist_ok=True)
    (ROOT / "watch" / "movement.json").write_text(json.dumps(movement, indent=1) + "\n")
    (ROOT / "watch" / "wordmark.json").write_text(json.dumps(wordmark(), indent=1) + "\n")


if __name__ == "__main__":
    main()
