"""Turns flat outlines into solid parts.

Every part of the watch comes out of the few functions in this file. There is
no 3D program and no bought model behind it. All sizes are in millimetres.
"""

import math

import numpy as np
import shapely
import triangle
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

TAU = 2 * math.pi


class Mesh:
    """Points, the normal of every point, and the triangles between them."""

    def __init__(self, points, normals, faces):
        self.p = np.asarray(points, float).reshape(-1, 3)
        self.n = np.asarray(normals, float).reshape(-1, 3)
        self.f = np.asarray(faces, int).reshape(-1, 3)

    @staticmethod
    def join(meshes):
        meshes = [m for m in meshes if m is not None and len(m.f)]
        if not meshes:
            return Mesh([], [], [])
        start = np.cumsum([0] + [len(m.p) for m in meshes[:-1]])
        return Mesh(
            np.concatenate([m.p for m in meshes]),
            np.concatenate([m.n for m in meshes]),
            np.concatenate([m.f + s for m, s in zip(meshes, start)]),
        )

    def moved(self, x=0.0, y=0.0, z=0.0):
        return Mesh(self.p + [x, y, z], self.n, self.f)

    def turned(self, degrees, axis="z"):
        a = math.radians(degrees)
        c, s = math.cos(a), math.sin(a)
        r = {
            "x": [[1, 0, 0], [0, c, -s], [0, s, c]],
            "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]],
            "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]],
        }[axis]
        r = np.array(r).T
        return Mesh(self.p @ r, self.n @ r, self.f)

    def flipped(self):
        """The mirror image from top to bottom, for parts seen from behind."""
        return Mesh(self.p * [1, 1, -1], self.n * [1, 1, -1], self.f[:, ::-1])

    def bent(self, height):
        """Moves every point to `height(x, y, z)` and turns the normals with it."""
        x, y, z = self.p.T
        e = 1e-4
        by_x = (height(x + e, y, z) - height(x - e, y, z)) / (2 * e)
        by_y = (height(x, y + e, z) - height(x, y - e, z)) / (2 * e)
        by_z = (height(x, y, z + e) - height(x, y, z - e)) / (2 * e)
        n = self.n.copy()
        n[:, 0] -= n[:, 2] * by_x / by_z
        n[:, 1] -= n[:, 2] * by_y / by_z
        n[:, 2] /= by_z
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        return Mesh(np.stack([x, y, height(x, y, z)], 1), n, self.f)

    def split(self, rule):
        """Two meshes: the triangles whose normal follows the rule, and the others."""
        yes = rule(self.n[self.f[:, 0]])
        return Mesh(self.p, self.n, self.f[yes]).used(), Mesh(self.p, self.n, self.f[~yes]).used()

    def used(self):
        """Without the points that no triangle needs."""
        keep, f = np.unique(self.f, return_inverse=True)
        return Mesh(self.p[keep], self.n[keep], f)

    def tidy(self):
        """Joins points that are the same."""
        key = np.round(np.hstack([self.p * 1e4, self.n * 1e2])).astype(np.int64)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        f = back.reshape(-1)[self.f]
        good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
        return Mesh(self.p[first], self.n[first], f[good])


# Outlines ------------------------------------------------------------------


def polygons(shape):
    if shape.is_empty:
        return []
    if isinstance(shape, Polygon):
        return [shape]
    return [g for g in shape.geoms if isinstance(g, Polygon) and g.area > 1e-6]


def rings(polygon):
    """Outer ring counter-clockwise, holes clockwise, without repeated points."""
    polygon = orient(polygon, 1.0)
    for ring in [polygon.exterior, *polygon.interiors]:
        p = np.asarray(ring.coords)[:-1, :2]
        step = np.hypot(*(np.roll(p, -1, 0) - p).T)
        p = p[step > 1e-5]
        if len(p) > 2:
            yield p


def circle(r, x=0.0, y=0.0, n=96):
    a = np.linspace(0, TAU, n, endpoint=False)
    return Polygon(np.stack([x + r * np.cos(a), y + r * np.sin(a)], 1))


def ring(outer, inner, x=0.0, y=0.0, n=96):
    return circle(outer, x, y, n).difference(circle(inner, x, y, n))


def polar(r, degrees):
    a = math.radians(degrees)
    return np.array([r * math.cos(a), r * math.sin(a)])


def arm(a, b, wide, narrow):
    """A straight arm from a to b that gets narrower."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    u = (b - a) / np.linalg.norm(b - a)
    s = np.array([-u[1], u[0]])
    return Polygon([a + s * wide / 2, a - s * wide / 2, b - s * narrow / 2, b + s * narrow / 2])


def fillet(shape, inside=0.0, outside=0.0, n=8):
    """Rounds the corners that go in and the corners that stick out."""
    if inside:
        shape = shape.buffer(inside, quad_segs=n).buffer(-inside, quad_segs=n)
    if outside:
        shape = shape.buffer(-outside, quad_segs=n).buffer(outside, quad_segs=n)
    return shape.simplify(0.002)


def curve(points, n=24):
    """A smooth line through the points (Catmull-Rom)."""
    p = [np.asarray(q, float) for q in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(
                0.5
                * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)
            )
    out.append(p[-2])
    return np.array(out)


# Solids --------------------------------------------------------------------


def _soft_pairs(start, end, soft):
    """Mixes the normals of two neighbours when the corner between them is soft."""
    same = np.sum(start * end, -1) > math.cos(math.radians(soft))
    mid = start + end
    mid = mid / np.maximum(np.linalg.norm(mid, axis=-1, keepdims=True), 1e-9)
    return same[..., None], mid


def _cap(contours, z, up, area):
    """Fills an outline with triangles."""
    points, lines, holes, at = [], [], [], 0
    for i, c in enumerate(contours):
        k = len(c)
        points.append(c)
        lines += [(at + j, at + (j + 1) % k) for j in range(k)]
        at += k
        if i:
            holes.append(np.array(Polygon(c).representative_point().coords[0]))
    data = dict(vertices=np.concatenate(points), segments=np.array(lines))
    if holes:
        data["holes"] = np.array(holes)
    flags = "pYYQ" + (f"q12a{area:.4f}" if area else "")
    got = triangle.triangulate(data, flags)
    v, f = got["vertices"], got["triangles"]
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    ab, ac = b - a, c - a
    wrong = ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0] < 0
    f[wrong] = f[wrong][:, ::-1]
    p = np.column_stack([v, np.full(len(v), z)])
    n = np.tile([0, 0, 1.0 if up else -1.0], (len(v), 1))
    return Mesh(p, n, f if up else f[:, ::-1])


def solid(shape, profile, soft=38, area=None, bottom=True, top=True, split=False):
    """Gives an outline a height.

    `profile` runs from the bottom to the top as (inset, height), so
    [(.1, 0), (0, .1), (0, .9), (.1, 1)] is a plate with a small polished edge.
    With `split` the flat faces, the walls and the edges come back separately.
    """
    face, wall, edge = [], [], []
    for g in polygons(shape):
        first, last = [], []
        for p in rings(g):
            e = np.roll(p, -1, 0) - p
            out = np.stack([e[:, 1], -e[:, 0]], 1) / np.hypot(*e.T)[:, None]
            before = np.roll(out, 1, 0)
            miter = (out + before) / np.maximum(1 + np.sum(out * before, 1), 0.35)[:, None]
            same, mid = _soft_pairs(out, before, soft)
            n_start = np.where(same, mid, out)
            n_end = np.roll(np.where(same, mid, before), -1, 0)
            q, miter_q = np.roll(p, -1, 0), np.roll(miter, -1, 0)
            first.append(p - miter * profile[0][0])
            last.append(p - miter * profile[-1][0])

            steps = np.diff(np.array(profile, float), axis=0)
            slope = np.stack([steps[:, 1], steps[:, 0]], 1) / np.hypot(*steps.T)[:, None]
            low, high = slope.copy(), slope.copy()
            for j in range(len(slope) - 1):
                if slope[j] @ slope[j + 1] > math.cos(math.radians(soft)):
                    m = slope[j] + slope[j + 1]
                    high[j] = low[j + 1] = m / np.linalg.norm(m)
            for j, ((i0, z0), (i1, z1)) in enumerate(zip(profile, profile[1:])):
                k = len(p)
                corners = [(p, miter, i0, z0), (q, miter_q, i0, z0), (q, miter_q, i1, z1), (p, miter, i1, z1)]
                pts = np.concatenate([np.column_stack([a - m * i, np.full(k, z)]) for a, m, i, z in corners])
                sides = [(n_start, low[j]), (n_end, low[j]), (n_end, high[j]), (n_start, high[j])]
                nrm = np.concatenate([np.column_stack([n * s[0], np.full(k, s[1])]) for n, s in sides])
                r = np.arange(k)
                f = np.concatenate(
                    [np.stack([r, r + k, r + 2 * k], 1), np.stack([r, r + 2 * k, r + 3 * k], 1)]
                )
                (wall if abs(i1 - i0) < 1e-9 else edge).append(Mesh(pts, nrm, f))
        if bottom:
            face.append(_cap(first, profile[0][1], False, area))
        if top:
            face.append(_cap(last, profile[-1][1], True, area))
    if split:
        return Mesh.join(face).tidy(), Mesh.join(wall).tidy(), Mesh.join(edge).tidy()
    return Mesh.join(face + wall + edge).tidy()


def plate(shape, low, high, edge=0.05, both=True, **more):
    """A flat part with a small slanted edge."""
    start = [(edge, low), (0, low + edge)] if both else [(0, low)]
    return solid(shape, [*start, (0, high - edge), (edge, high)], **more)


def pillow(shape, low, high, r, n=4, **more):
    """A flat part with a round edge on top."""
    a = np.linspace(0, math.pi / 2, n + 1)
    top = [(r - r * math.cos(t), high - r + r * math.sin(t)) for t in a]
    return solid(shape, [(0, low), *top], **more)


def lathe(outline, n=160, soft=38):
    """Turns a closed (radius, height) outline around the middle."""
    p = np.asarray(outline, float)
    if Polygon(p).exterior.is_ccw is False:
        p = p[::-1]
    e = np.roll(p, -1, 0) - p
    keep = np.hypot(*e.T) > 1e-6
    p = p[keep]
    e = np.roll(p, -1, 0) - p
    out = np.stack([e[:, 1], -e[:, 0]], 1) / np.hypot(*e.T)[:, None]
    before = np.roll(out, 1, 0)
    same, mid = _soft_pairs(out, before, soft)
    start, end = np.where(same, mid, out), np.roll(np.where(same, mid, before), -1, 0)
    a = np.linspace(0, TAU, n, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    meshes = []
    for i, (r0, z0) in enumerate(p):
        r1, z1 = p[(i + 1) % len(p)]
        if r0 < 1e-6 and r1 < 1e-6:
            continue
        pts = np.concatenate([np.stack([r * c, r * s, np.full(n, z)], 1) for r, z in ((r0, z0), (r1, z1))])
        nrm = np.concatenate(
            [np.stack([m[0] * c, m[0] * s, np.full(n, m[1])], 1) for m in (start[i], end[i])]
        )
        k = np.arange(n)
        j = (k + 1) % n
        f = []
        if r0 > 1e-6:
            f.append(np.stack([k, j, j + n], 1))
        if r1 > 1e-6:
            f.append(np.stack([k, j + n, k + n], 1))
        meshes.append(Mesh(pts, nrm, np.concatenate(f)))
    return Mesh.join(meshes).tidy()


def disc(r, low, high, edge=0.05, n=64):
    """A small round part: a pin, a post or a lid."""
    return lathe(
        [(0, low), (r - edge, low), (r, low + edge), (r, high - edge), (r - edge, high), (0, high)], n
    )


def skin(rows, closed=True, soft=50):
    """Lays a surface over rows of points, with smooth normals."""
    rows = np.asarray(rows, float)
    m, k = rows.shape[:2]
    index = np.arange(m * k).reshape(m, k)
    a, b = index[:-1], index[1:]
    a2, b2 = np.roll(a, -1, 1), np.roll(b, -1, 1)
    if not closed:
        a, b, a2, b2 = a[:, :-1], b[:, :-1], a2[:, :-1], b2[:, :-1]
    f = np.concatenate([np.stack([a, a2, b2], -1).reshape(-1, 3), np.stack([a, b2, b], -1).reshape(-1, 3)])
    p = rows.reshape(-1, 3)
    face_n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n = np.zeros_like(p)
    for i in range(3):
        np.add.at(n, f[:, i], face_n)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return Mesh(p, n, f)


def facets(corners, faces):
    """A cut shape: every face is flat."""
    c = np.asarray(corners, float)
    p, n, f = [], [], []
    for face in faces:
        q = c[list(face)]
        m = np.cross(q[1] - q[0], q[2] - q[0])
        m /= np.linalg.norm(m)
        at = len(p)
        p += list(q)
        n += [m] * len(q)
        f += [(at, at + i, at + i + 1) for i in range(1, len(q) - 1)]
    return Mesh(p, n, f)


# Letters ---------------------------------------------------------------------


def letters(font_file, text, size, language=None, right_to_left=False, spacing=0.0):
    """The outline of a word, set by the same engine that browsers use."""
    import uharfbuzz as hb
    from fontTools.pens.basePen import BasePen
    from fontTools.ttLib import TTFont

    class Flat(BasePen):
        def __init__(self, glyphs):
            super().__init__(glyphs)
            self.contours = []

        def _moveTo(self, p):
            self.contours.append([p])

        def _lineTo(self, p):
            self.contours[-1].append(p)

        def _curveToOne(self, a, b, c):
            s = self._getCurrentPoint()
            for t in np.linspace(0, 1, 9)[1:]:
                u = 1 - t
                self.contours[-1].append(
                    tuple(
                        u**3 * s[i] + 3 * u * u * t * a[i] + 3 * u * t * t * b[i] + t**3 * c[i]
                        for i in (0, 1)
                    )
                )

    ttf = TTFont(font_file)
    font = hb.Font(hb.Face(hb.Blob.from_file_path(str(font_file))))
    run = hb.Buffer()
    run.add_str(text)
    run.guess_segment_properties()
    if language:
        run.language = language
    if right_to_left:
        run.direction = "rtl"
    hb.shape(font, run)
    glyphs, names = ttf.getGlyphSet(), ttf.getGlyphOrder()
    x, parts = 0.0, []
    for info, at in zip(run.glyph_infos, run.glyph_positions):
        pen = Flat(glyphs)
        glyphs[names[info.codepoint]].draw(pen)
        shape = Polygon()
        for c in pen.contours:
            if len(c) > 2:
                shape = shape.symmetric_difference(Polygon(c).buffer(0))
        parts.append(shapely.affinity.translate(shape, x + at.x_offset, at.y_offset))
        x += at.x_advance + spacing * ttf["head"].unitsPerEm
    word = unary_union(parts)
    k = size / ttf["head"].unitsPerEm
    word = shapely.affinity.scale(word, k, k, origin=(0, 0))
    return word.simplify(size * 0.0012)


def centred(shape, x=0.0, y=0.0):
    a, b, c, d = shape.bounds
    return shapely.affinity.translate(shape, x - (a + c) / 2, y - (b + d) / 2)


def flat(shape, z, area=None):
    """Only the upper face of an outline: for print and engraving."""
    return Mesh.join([_cap(list(rings(g)), z, True, area) for g in polygons(shape)])


__all__ = [n for n in dir() if not n.startswith("_")]
