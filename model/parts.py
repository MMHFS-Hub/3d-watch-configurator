"""All parts of the watch.

Heights: 0 is a little under the dial, the front is plus, the back is minus.
"""

import math
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

import escapement
from layout import (
    AT,
    BRIDGES,
    DIAL,
    PAIRS,
    PLATE,
    WINDOW_INNER,
    WINDOW_OUTER,
    WINDOW_SHIFT,
    WINDOW_SIDE,
    pinion_turn,
)
from shapes import *

FONTS = Path(__file__).parent / "fonts"
LATIN = FONTS / "Jost-Medium.ttf"
URDU = FONTS / "NotoNastaliqUrdu-SemiBold.ttf"


class Part:
    """A part with its own middle, so that the browser can turn and lift it."""

    def __init__(self, name, at=(0, 0)):
        self.name = name
        self.at = np.array([at[0], at[1], 0.0])
        self.meshes = {}

    def add(self, material, *meshes):
        self.meshes.setdefault(material, []).extend(meshes)
        return self


# The window in the dial: a crescent -------------------------------------------

_shift = -polar(WINDOW_SHIFT, WINDOW_SIDE)
WINDOW = fillet(circle(WINDOW_OUTER, n=240).difference(circle(WINDOW_INNER, *_shift, n=280)), outside=0.2)


# Gears ------------------------------------------------------------------------


def wheel_teeth(pair, turn=0.0):
    """The outline of a wheel: straight flanks, round tips."""
    z, _, m = PAIRS[pair]
    r, step = m * z / 2, 360 / z
    half, pts = step * 0.235, []
    for i in range(z):
        c = turn + i * step
        pts += [polar(r - 1.45 * m, c - half * 0.92), polar(r, c - half)]
        pts += [polar(r + 1.2 * m * t, c - half * (1 - t**2.4)) for t in (0.45, 0.8)]
        pts.append(polar(r + 1.2 * m, c))
        pts += [polar(r + 1.2 * m * t, c + half * (1 - t**2.4)) for t in (0.8, 0.45)]
        pts += [polar(r, c + half), polar(r - 1.45 * m, c + half * 0.92)]
    return Polygon(pts)


def pinion_leaves(pair, turn=0.0):
    """The outline of a pinion: few, thin, round leaves."""
    _, z, m = PAIRS[pair]
    r, step = m * z / 2, 360 / z
    half, pts = step * 0.165, []
    for i in range(z):
        c = turn + i * step
        pts += [polar(r - 1.65 * m, c - half * 0.95), polar(r, c - half)]
        for a in (-60, -30, 0, 30, 60):
            t = math.radians(a)
            pts.append(polar(r + 0.72 * m * math.cos(t), c + half * math.sin(t)))
        pts += [polar(r, c + half), polar(r - 1.65 * m, c + half * 0.95)]
    return Polygon(pts)


def crossed(outline, rim, hub, arms, wide=0.62, narrow=0.42, turn=0.0):
    """Cuts the spaces between the arms out of a wheel."""
    space = ring(rim, hub, n=180)
    for i in range(arms):
        a = turn + 360 * i / arms
        space = space.difference(arm(polar(hub * 0.5, a), polar(rim * 1.05, a), wide, narrow))
    return outline.difference(fillet(space, outside=0.16))


def pinion(pair, low, high, turn):
    return plate(pinion_leaves(pair, turn), low, high, 0.03)


def turn_for(pair, wheel_name, pinion_name):
    z, p, _ = PAIRS[pair]
    return pinion_turn(AT[wheel_name], AT[pinion_name], z, p)


def train():
    out = []
    thin = 0.028

    b = Part("barrel", AT["barrel"])
    b.add("brass", plate(wheel_teeth("barrel-centre").difference(circle(5.3)), -2.35, -1.95, thin))
    b.add(
        "brass",
        lathe([(5.32, -3.25), (5.62, -3.25), (5.68, -3.19), (5.68, -1.76), (5.62, -1.7), (5.32, -1.7)], 180),
    )
    holes = fillet(
        unary_union(
            [
                ring(4.75, 2.1).intersection(
                    Polygon([(0, 0), polar(9, a), polar(12, a + 24), polar(9, a + 48)])
                )
                for a in (0, 72, 144, 216, 288)
            ]
        ),
        outside=0.3,
    )
    lid = circle(5.34, n=160).difference(holes)
    b.add("brass", plate(lid, -3.3, -3.12, 0.04, area=0.5), plate(lid, -1.86, -1.68, 0.04, area=0.5))
    a = np.linspace(0, 8.5 * TAU, 900)
    r = 1.5 + (5.18 - 1.5) * a / a[-1]
    spring = LineString(np.stack([r * np.cos(a), r * np.sin(a)], 1)).buffer(0.06, cap_style="flat")
    b.add("spring", solid(spring, [(0, -3.05), (0, -1.95)], bottom=True))
    b.add("steel", disc(1.45, -3.36, -1.62), disc(0.62, -5.0, -0.8))
    out.append(b)

    c = Part("centre", AT["centre"])
    c.add("steel", pinion("barrel-centre", -2.55, -1.75, turn_for("barrel-centre", "barrel", "centre")))
    c.add(
        "brass", plate(crossed(wheel_teeth("centre-third"), 3.72, 0.85, 4, 0.7, 0.46, 20), -3.66, -3.46, thin)
    )
    c.add("steel", disc(0.42, -3.72, -0.7), disc(0.85, -3.74, -3.6))
    out.append(c)

    t = Part("third", AT["third"])
    t.add("steel", pinion("centre-third", -3.8, -3.32, turn_for("centre-third", "centre", "third")))
    t.add("brass", plate(crossed(wheel_teeth("third-fourth"), 3.2, 0.7, 5, 0.55, 0.38, 8), -2.78, -2.6, thin))
    t.add("steel", disc(0.3, -4.95, -1.2), disc(0.62, -2.84, -2.55))
    out.append(t)

    f = Part("fourth", AT["fourth"])
    f.add("steel", pinion("third-fourth", -2.96, -2.42, turn_for("third-fourth", "third", "fourth")))
    f.add(
        "brass", plate(crossed(wheel_teeth("fourth-escape"), 3.32, 0.62, 5, 0.5, 0.34, 0), -3.24, -3.08, thin)
    )
    f.add("steel", disc(0.24, -4.3, -1.1), disc(0.55, -3.3, -3.02))
    out.append(f)

    e = Part("escape", AT["escape"])
    e.add("steel", pinion("fourth-escape", -3.42, -2.88, turn_for("fourth-escape", "fourth", "escape")))
    starts, _ = escapement.solve(3)
    body = crossed(escapement.escape_teeth(starts[0]), 1.52, 0.42, 4, 0.3, 0.22, 10)
    e.add("polished", plate(body, -2.36, -2.2, 0.02))
    e.add("steel", disc(0.2, -4.3, -1.1), disc(0.4, -2.9, -2.14))
    out.append(e)

    k = Part("fork", AT["fork"])
    k.add("polished", plate(escapement.fork_body(), -2.38, -2.2, 0.03))
    for s in escapement.stones():
        k.add("ruby", plate(affinity.translate(s, *-AT["fork"]), -2.46, -2.12, 0.02))
    k.add("steel", disc(0.17, -4.3, -1.1), disc(0.3, -2.42, -2.1))
    out.append(k)

    w = Part("balance", AT["balance"])
    rim = ring(3.78, 3.3, n=200)
    arms = [arm(polar(0.3, x), polar(3.5, x), 0.62, 0.44) for x in (0, 120, 240)]
    body = fillet(unary_union([rim, circle(0.75), *arms]), inside=0.3)
    w.add("balance", plate(body, -3.3, -2.86, 0.06))
    for i in range(12):
        a = 15 + 30 * i
        screw = lathe(
            [(0, 0), (0.17, 0), (0.17, 0.08), (0.24, 0.08), (0.24, 0.32), (0.2, 0.36), (0, 0.36)], 20
        )
        w.add("balance", screw.turned(90, "y").moved(3.72, 0, -3.08).turned(a))
    w.add("steel", disc(0.2, -4.4, -1.1), disc(1.02, -2.62, -2.5), disc(0.5, -2.95, -2.3))
    towards = math.degrees(math.atan2(*(AT["fork"] - AT["balance"])[::-1]))
    w.add("ruby", disc(0.085, -2.52, -2.1, 0.02, 20).moved(*polar(escapement.PIN, towards)))
    out.append(w)

    h = Part("hairspring", AT["balance"])
    a = np.linspace(0, 11 * TAU, 1500)
    r = 0.62 + (2.72 - 0.62) * a / a[-1]
    coil = LineString(np.stack([r * np.cos(a), r * np.sin(a)], 1)).buffer(0.026, cap_style="flat")
    h.add("blue", solid(coil, [(0, -3.72), (0, -3.5)]))
    h.add("steel", disc(0.6, -3.76, -3.44))
    out.append(h)
    return out


def seconds_drive():
    """The wheel at the back that turns the hand in the middle."""
    thin = 0.028
    w = Part("third-back", AT["third"])
    body = crossed(wheel_teeth("third-seconds"), 3.75, 0.75, 6, 0.55, 0.36)
    w.add("brass", plate(body, -5.12, -4.95, thin))
    w.add("steel", disc(0.62, -5.24, -4.9), disc(0.22, -5.32, -4.8))
    p = Part("seconds-pinion", AT["centre"])
    p.add("steel", pinion("third-seconds", -5.3, -4.86, turn_for("third-seconds", "third", "centre")))
    p.add("steel", disc(0.2, -5.4, 2.2))
    return [w, p]


def motion_works():
    """Under the dial: from one turn an hour to one turn in twelve hours."""
    c = Part("cannon", AT["centre"])
    leaves = pinion_leaves("cannon-minute", turn_for("cannon-minute", "minute", "centre"))
    c.add("steel", plate(leaves, -0.55, -0.2, 0.03), disc(0.44, -0.2, 1.9))
    m = Part("minute-wheel", AT["minute"])
    m.add("brass", plate(crossed(wheel_teeth("cannon-minute"), 1.2, 0.5, 3, 0.3, 0.3), -0.52, -0.36, 0.028))
    h = Part("hour-wheel", AT["centre"])
    h.add("brass", plate(wheel_teeth("minute-hour").difference(circle(0.5)), -0.14, 0.04, 0.028))
    h.add("brass", lathe([(0.5, 0.0), (0.7, 0.0), (0.7, 1.4), (0.5, 1.4)], 48))
    m.add(
        "steel",
        plate(pinion_leaves("minute-hour", turn_for("minute-hour", "centre", "minute")), -0.36, 0.14, 0.03),
    )
    return [c, m, h]


# Plate, bridges, jewels and screws ----------------------------------------------


def jewel(r, high, up=True, hole=0.12):
    """A ruby with a hole and a small bowl for the oil."""
    bowl = [
        (r, 0),
        (r, 0.2),
        (r - 0.05, 0.25),
        (hole + 0.32 * r, 0.25),
        (hole + 0.12 * r, 0.17),
        (hole, 0.08),
        (hole, 0),
    ]
    m = lathe(bowl, 40, soft=50)
    return m.moved(z=high - 0.25) if up else m.flipped().moved(z=high + 0.25)


def setting(r, high, up=True, wide=0.17):
    m = lathe(
        [(r, 0), (r + wide, 0), (r + wide, 0.23), (r + wide - 0.05, 0.28), (r + 0.05, 0.28), (r, 0.23)], 48
    )
    return m.moved(z=high - 0.26) if up else m.flipped().moved(z=high + 0.26)


def screw(r, high, turn=20.0, up=True, deep=0.3):
    slot = affinity.rotate(box(-2 * r, -0.13 * r, 2 * r, 0.13 * r), turn, origin=(0, 0))
    head = circle(r, n=40)
    m = Mesh.join(
        [
            solid(head, [(0, -deep), (0, -0.02)]),
            solid(head.difference(slot), [(0, -0.02), (0, 0.14), (0.07 * r + 0.02, 0.19)], bottom=False),
        ]
    )
    return m.moved(z=high) if up else m.turned(180, "y").moved(z=high)


FRONT_ARMS = {  # pivot: where the finger starts, width there, width at the jewel, size of the end
    "fourth": (polar(13.6, 192.5), 1.7, 0.85, 0.84),
    "escape": (polar(13.6, 223.1), 1.7, 0.75, 0.76),
    "balance": (polar(13.6, 270), 2.1, 1.1, 1.14),
    "fork": (np.array([0.2, -2.2]), 1.7, 0.62, 0.64),
    "third": (np.array([-2.6, 2.6]), 3.0, 2.0, 1.05),
}


def main_plate():
    disc_ = circle(14.2, n=240)
    opening = WINDOW.buffer(-0.35, quad_segs=24)
    shape = disc_.difference(opening)
    for name, (start, wide, narrow, end) in FRONT_ARMS.items():
        shape = unary_union([shape, arm(start, AT[name], wide, narrow), circle(end, *AT[name], n=48)])
    shape = fillet(shape.intersection(disc_), inside=0.45)
    jewels = {"fourth": 0.42, "escape": 0.38, "fork": 0.3, "balance": 0.62, "third": 0.52, "barrel": 0.95}
    for name, r in jewels.items():
        shape = shape.difference(circle(r + 0.16, *AT[name], n=48))
    shape = shape.difference(circle(0.62, n=40))
    face, wall, edge = solid(
        shape,
        [(0.09, PLATE[0]), (0, PLATE[0] + 0.09), (0, PLATE[1] - 0.11), (0.11, PLATE[1])],
        area=0.3,
        split=True,
    )
    p = Part("plate")
    p.add("plate", face).add("plate-edge", wall, edge)
    for name, r in jewels.items():
        x, y = AT[name]
        p.add("ruby", jewel(r, PLATE[1] - 0.02).moved(x, y)).add(
            "gold", setting(r, PLATE[1] + 0.02).moved(x, y)
        )
    # the spring that protects the balance when the watch falls
    x, y = AT["balance"]
    lyre = unary_union(
        [ring(0.5, 0.4), *[arm(polar(0.42, a), polar(0.72, a), 0.14, 0.2) for a in (90, 210, 330)]]
    )
    p.add("gold", plate(lyre, PLATE[1] + 0.0, PLATE[1] + 0.07, 0.015).moved(x, y))
    for a, r, t in [(55, 12.9, 30), (100, 12.9, 75), (352, 12.9, 10), (312, 13.0, 140)]:
        p.add("blue", screw(0.55, PLATE[1], t).moved(*polar(r, a)))
    return p


def bridges():
    low, high = BRIDGES
    whole = circle(13.9, n=240)
    b, e, f = AT["balance"], AT["escape"], AT["fork"]
    gap = 0.17
    foot = whole.intersection(circle(3.1, 8.4, -9.2)).difference(circle(4.95, *b))
    cock = fillet(
        unary_union(
            [foot, circle(1.55, *b), arm((8.6, -9.4), b, 4.6, 2.7).difference(circle(0.01))]
        ).intersection(whole),
        inside=0.8,
        outside=0.25,
    )
    free = whole.difference(circle(4.85, *b, n=120)).difference(
        unary_union([foot, arm((8.6, -9.4), b, 4.6, 2.7)]).buffer(2 * gap)
    )
    cut = LineString(
        curve([(-2.6, 15), (-1.7, 9.5), (-1.9, 5.0), (-1.55, 1.0), (-1.9, -1.6), (-0.6, -3.6), (1.4, -4.6)])
    ).buffer(gap)
    halves = sorted(polygons(free.difference(cut)), key=lambda g: -g.area)
    barrel_bridge, train_bridge = halves[0], halves[1]
    # an opening behind the escape wheel, with a finger for its jewel
    see = circle(3.05, *e, n=80)
    finger = unary_union([arm(polar(13.7, 222), e, 2.6, 1.1), circle(0.95, *e)])
    train_bridge = train_bridge.difference(see.difference(finger))
    finger2 = unary_union([arm((-0.4, -1.6), f, 2.4, 1.0), circle(0.8, *f)])
    barrel_bridge = unary_union([barrel_bridge, finger2.difference(train_bridge.buffer(2 * gap))])
    jewels = {
        "barrel_bridge": {"barrel": 1.0, "centre": 0.62, "fork": 0.42},
        "train_bridge": {"third": 0.55, "fourth": 0.5, "escape": 0.45},
        "cock": {"balance": 0.72},
    }
    screws = {
        "barrel_bridge": [(9.9, 8.6, 15), (-0.1, 12.6, 70), (12.7, -3.6, 120)],
        "train_bridge": [(-4.6, 11.9, 35), (-12.4, 3.6, 95), (-10.4, -8.2, 160)],
        "cock": [(8.9, -9.4, 50)],
    }
    p = Part("bridges")
    for name, shape in {"barrel_bridge": barrel_bridge, "train_bridge": train_bridge, "cock": cock}.items():
        shape = fillet(shape, inside=0.35, outside=0.3)
        for k, r in jewels[name].items():
            shape = shape.difference(circle(r + 0.16, *AT[k], n=48))
        for x, y, _ in screws[name]:
            shape = shape.difference(circle(0.78, x, y, n=40))
        face, wall, edge = solid(
            shape,
            [(0.24, low), (0.08, low + 0.1), (0, low + 0.26), (0, high - 0.05), (0.05, high)],
            area=0.3,
            split=True,
        )
        behind, inside = face.split(lambda n: n[:, 2] < 0)
        p.add("bridge", behind).add("inside", inside).add("bridge-edge", wall, edge)
        for k, r in jewels[name].items():
            x, y = AT[k]
            p.add("ruby", jewel(r, low + 0.02, up=False).moved(x, y)).add(
                "gold", setting(r, low - 0.03, up=False).moved(x, y)
            )
        for x, y, t in screws[name]:
            p.add("blue", screw(0.68, low + 0.1, t, up=False, deep=0.76).moved(x, y))
    x, y = AT["balance"]
    lyre = unary_union(
        [ring(0.56, 0.44), *[arm(polar(0.46, a), polar(0.8, a), 0.15, 0.22) for a in (30, 150, 270)]]
    )
    p.add("gold", plate(lyre, low - 0.08, low - 0.01, 0.015).moved(x, y))
    # the block that holds the outer end of the hairspring
    p.add("steel", disc(0.22, -4.2, -3.44, 0.03, 24).moved(x + 2.74, y - 0.0))
    # the wheels that wind the spring
    gx, gy = AT["barrel"]
    PAIRS["ratchet"] = (46, 22, 0.165)
    ratchet = wheel_teeth("ratchet").difference(circle(0.7))
    p.add("wind", plate(ratchet, low - 0.3, low - 0.03, 0.05, area=0.4).moved(gx, gy))
    PAIRS["crown-wheel"] = (22, 46, 0.165)
    d = 0.165 * (46 + 22) / 2
    at = AT["barrel"] + polar(d, -42)
    t = pinion_turn(AT["barrel"], at, 46, 22)
    p.add(
        "wind",
        plate(
            wheel_teeth("crown-wheel", t).difference(circle(0.5)), low - 0.3, low - 0.03, 0.05, area=0.3
        ).moved(*at),
    )
    p.add(
        "blue",
        screw(1.15, low - 0.28, 65, up=False).moved(gx, gy),
        screw(0.8, low - 0.28, 100, up=False).moved(*at),
    )
    word = centred(letters(LATIN, "28 800 beats an hour", 0.92, spacing=0.03), -4.1, 9.9)
    p.add("engraved", flat(word, 0).turned(180, "y").moved(z=low - 0.004))
    return p


def rotor():
    """The weight that winds the spring when the arm moves."""
    low, high = -6.42, -5.5
    half = Polygon([(0, 0), *[polar(20, a) for a in range(180, 361, 6)]])
    rim = ring(13.45, 10.7, n=260).intersection(half.buffer(0.9))
    web = ring(11.0, 1.6, n=200).intersection(unary_union([half.buffer(0.35), circle(2.7)]))
    cut = ring(9.9, 3.5, n=160).intersection(half.buffer(-0.75))
    for a in (225, 270, 315):
        cut = cut.difference(arm((0, 0), polar(12, a), 1.0, 1.5))
    web = web.difference(fillet(cut, outside=0.55))
    p = Part("rotor")
    f, w, e = solid(
        fillet(rim, outside=0.25),
        [(0.3, low), (0.12, low + 0.1), (0, low + 0.32), (0, high - 0.08), (0.08, high)],
        area=0.6,
        split=True,
    )
    p.add("rotor", f).add("rotor-edge", w, e)
    f, w, e = solid(
        fillet(web, inside=0.4),
        [(0.12, low + 0.3), (0, low + 0.42), (0, high - 0.2), (0.05, high - 0.15)],
        area=0.5,
        split=True,
    )
    p.add("rotor-web", f).add("rotor-edge", w, e)
    p.add("steel", lathe([(1.0, low + 0.2), (1.62, low + 0.2), (1.62, high - 0.1), (1.0, high - 0.1)], 64))
    for i in range(9):
        a = np.linspace(-math.pi / 2, math.pi / 2, 9)
        ball = lathe([(0.17 * math.cos(t), 0.17 * math.sin(t)) for t in a], 14, soft=80)
        p.add("polished", ball.moved(*polar(1.32, 40 * i), low + 0.22))
    p.add("blue", screw(0.92, low + 0.25, 25, up=False))
    word = arc_word("LAMHA   AUTOMATIC", 1.25, 12.55, inwards=True, spacing=0.12)
    p.add("engraved", flat(word, 0).turned(180, "y").moved(z=low - 0.004))
    return p


def arc_word(text, size, r, inwards=False, spacing=0.05, middle=-90.0):
    """Sets a word along a circle, one letter after the other."""
    out, widths = [], []
    for ch in text:
        g = letters(LATIN, ch, size) if ch != " " else None
        w = (g.bounds[2] - g.bounds[0]) if g is not None and not g.is_empty else size * 0.22
        out.append(g)
        widths.append(w + size * spacing)
    total = sum(widths) - size * spacing
    s, placed = -total / 2, []
    for g, w in zip(out, widths):
        if g is not None and not g.is_empty:
            mid = s + (w - size * spacing) / 2
            a = math.degrees(mid / r)
            g = affinity.translate(g, -(g.bounds[0] + g.bounds[2]) / 2, r * (-1 if inwards else 1))
            placed.append(affinity.rotate(g, a if inwards else -a, origin=(0, 0)))
        s += w
    word = unary_union(placed)
    base = -90 if inwards else 90
    return affinity.rotate(word, middle - base, origin=(0, 0))


# Dial and hands -------------------------------------------------------------------


def cut_bar(wide, long, high):
    """An hour mark with a cut top, like a small roof."""
    w, l, e = wide / 2, long / 2, high * 0.6
    c = [
        (-w, -l, 0),
        (w, -l, 0),
        (w, l, 0),
        (-w, l, 0),
        (-w, -l, e),
        (w, -l, e),
        (w, l, e),
        (-w, l, e),
        (0, -l + w * 0.9, high),
        (0, l - w * 0.9, high),
    ]
    left = facets(c, [(7, 4, 8, 9)])
    rest = facets(
        c, [(5, 6, 9, 8), (4, 5, 8), (6, 7, 9), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    )
    return left, rest


def dial():
    low, high = DIAL
    p = Part("dial")
    shape = circle(17.25, n=280).difference(unary_union([circle(0.85, n=48), WINDOW]))
    face, wall, edge = solid(shape, [(0, low), (0, high - 0.05), (0.05, high)], area=0.8, split=True)
    p.add("dial", face).add("applied", wall, edge)
    frame = WINDOW.buffer(0.46, quad_segs=16).difference(WINDOW.buffer(0.02, quad_segs=16))
    p.add(
        "applied",
        solid(
            frame,
            [(0, high - 0.02), (0, high + 0.16), (0.05, high + 0.24), (0.16, high + 0.28)],
            bottom=False,
        ),
    )
    ticks = []
    for i in range(60):
        big = i % 5 == 0
        w = 0.17 if big else 0.055
        ticks.append(affinity.rotate(box(-w, 16.2, w, 16.95 if big else 16.75), -6 * i, origin=(0, 0)))
    p.add("print", flat(unary_union(ticks), high + 0.006))
    p.add("print", flat(centred(letters(LATIN, "Automatic", 1.05, spacing=0.06), 0.35, 4.55), high + 0.006))
    logo = letters(URDU, "لمحہ", 3.15, "ur", True)
    p.add(
        "applied", plate(centred(logo, 0.35, 8.35), high - 0.02, high + 0.26, 0.055, both=False, bottom=False)
    )
    return p


def marks():
    high = DIAL[1]
    bars = Part("marks-bars")
    for i in range(12):
        for dx in ((-0.42, 0.42) if i == 0 else (0,)):
            left, rest = cut_bar(0.66 if i else 0.58, 2.35, 0.34)
            for m, mesh in (("applied", left), ("applied-brushed", rest)):
                bars.add(m, mesh.moved(dx, 14.65, high - 0.01).turned(-30 * i))
    latin, urdu = Part("marks-latin"), Part("marks-urdu")
    for i in range(12):
        n = i or 12
        x, y = polar(14.62, 90 - 30 * i)
        a = centred(letters(LATIN, str(n), 3.0), x, y)
        b = centred(letters(URDU, "".join(chr(0x06F0 + int(d)) for d in str(n)), 3.15, "ur"), x, y)
        latin.add("applied", plate(a, high - 0.02, high + 0.26, 0.05, both=False, bottom=False))
        urdu.add("applied", plate(b, high - 0.02, high + 0.26, 0.05, both=False, bottom=False))
    return [bars, latin, urdu]


def cut_hand(long, tail, half, low, high):
    """A hand with a ridge: one side polished, one side brushed."""
    e = low + (high - low) * 0.35
    y = long * 0.16
    c = [
        (0, long, low),
        (half, y, low),
        (0, -tail, low),
        (-half, y, low),
        (0, long, e),
        (half, y, e),
        (0, -tail, e),
        (-half, y, e),
        (0, long - 0.35, high),
        (0, -tail + 0.35, high),
    ]
    left = facets(c, [(7, 9, 8), (4, 7, 8), (7, 6, 9)])
    rest = facets(
        c,
        [
            (5, 8, 9),
            (5, 4, 8),
            (6, 5, 9),
            (1, 0, 4, 5),
            (2, 1, 5, 6),
            (3, 2, 6, 7),
            (0, 3, 7, 4),
            (0, 1, 2, 3),
        ],
    )
    return left, rest


def hands():
    out = []
    for name, long, tail, half, low, high, hub in [
        ("hour", 8.7, 2.1, 0.86, 1.3, 1.62, 1.02),
        ("minute", 13.7, 2.5, 0.72, 1.74, 2.02, 0.86),
    ]:
        p = Part(f"hand-{name}")
        left, rest = cut_hand(long, tail, half, low, high)
        p.add("applied", left, disc(hub, low - 0.04, high + 0.03, 0.06)).add("applied-brushed", rest)
        out.append(p)
    p = Part("hand-second")
    needle = Polygon([(-0.13, -3.1), (0.13, -3.1), (0.11, 0), (0.045, 16.3), (-0.045, 16.3), (-0.11, 0)])
    moon = circle(0.95, 0, -4.0, 64).difference(circle(0.78, 0.0, -4.36, 64))
    p.add("second", plate(unary_union([needle, moon, circle(0.55)]), 2.16, 2.27, 0.02))
    p.add("second", disc(0.42, 2.1, 2.42, 0.05))
    out.append(p)
    return out


# Case, glass and strap --------------------------------------------------------------

CASE_TOP, CASE_LOW = 1.5, -5.2


def lug_height(x, y, z):
    t = np.sqrt(np.maximum(np.hypot(x, y) - 19.35, 0) ** 2 + 1) - 1
    top = CASE_TOP - 0.25 * t - 0.075 * t**2
    low = CASE_LOW - 0.12 * t - 0.03 * t**2
    return low + (z - CASE_LOW) / (CASE_TOP - CASE_LOW) * (top - low)


def case_outline():
    out = [circle(19.4, n=300)]
    p0, p1, p2, p3 = (np.array(q) for q in ((13.0, 23.2), (14.1, 19.4), (17.5, 12.4), (19.1, 3.4)))
    t = np.linspace(0, 1, 40)[:, None]
    side = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t**2 * p2 + t**3 * p3
    horn = Polygon([(10.15, 8), (10.15, 23.6), (12.8, 23.6), *side, (15, 3)])
    for sx in (1, -1):
        for sy in (1, -1):
            out.append(affinity.scale(horn, sx, sy, origin=(0, 0)))
    return fillet(unary_union(out), inside=0.9, outside=0.7, n=12).segmentize(0.8)


def case():
    p = Part("case")
    shape = case_outline().difference(circle(17.6, n=300))
    profile = [
        (0.4, CASE_LOW),
        (0, CASE_LOW + 0.4),
        *[(0, z) for z in np.linspace(CASE_LOW + 1.6, CASE_TOP - 1.7, 4)],
        (0, CASE_TOP - 0.75),
        (0.62, CASE_TOP),
    ]
    face, wall, edge = solid(shape, profile, area=0.9, split=True)
    p.add("case-brushed", face.bent(lug_height), wall.bent(lug_height)).add("case", edge.bent(lug_height))
    p.add("holder", lathe([(14.35, -4.85), (17.65, -4.85), (17.65, 0.4), (14.35, 0.4)], 200))
    for y in (21.35, -21.35):
        p.add("case", disc(0.75, -10.4, 10.4, 0.1, 24).turned(90, "y").moved(0, y, -4.35))
    return p


def crown():
    p = Part("crown", (0, 0))
    r, n = 3.05, 40
    a = np.linspace(0, TAU, n * 8, endpoint=False)
    k = r + 0.13 * np.clip(1.6 * np.cos(n * a), -1, 1)
    grip = Polygon(np.stack([k * np.cos(a), k * np.sin(a)], 1))
    body = Mesh.join(
        [
            solid(grip, [(0.5, 0.0), (0.12, 0.25), (0, 0.5), (0, 2.3), (0.12, 2.6), (0.5, 2.85)], soft=30),
            lathe([(0, -0.9), (1.9, -0.9), (1.9, 0.1), (0, 0.1)], 48),
            lathe([(0, 2.8), (2.45, 2.8), (2.3, 2.95), (0, 3.02)], 72),
        ]
    )
    moon = fillet(circle(1.35, n=80).difference(circle(1.2, 0.62, 0.62, 80)), outside=0.05)
    sign = plate(moon, 2.95, 3.2, 0.06, both=False, bottom=False)
    for m, mesh in (("case", body), ("case", sign)):
        p.add(m, mesh.turned(90, "y").moved(19.75, 0, -1.75))
    return p


def bezel():
    p = Part("bezel")
    p.add(
        "case",
        lathe(
            [
                (17.62, 1.3),
                (19.32, 1.3),
                (19.4, 1.38),
                (19.4, 1.72),
                (19.32, 1.8),
                (19.05, 1.84),
                (18.98, 1.98),
                (18.86, 2.35),
                (18.6, 2.75),
                (18.25, 3.06),
                (17.9, 3.22),
                (17.66, 3.24),
                (17.56, 3.16),
                (17.52, 3.0),
                (17.52, 1.3),
            ],
            300,
            soft=30,
        ),
    )
    p.add("rehaut", lathe([(17.02, 0.86), (17.53, 0.86), (17.53, 2.95), (17.42, 2.95)], 240))
    return p


def crystal():
    r = np.linspace(17.2, 0, 24)
    top = [(17.5, 2.7), (17.5, 3.28), (17.36, 3.42), *[(x, 3.42 + 0.95 * (1 - (x / 17.36) ** 2)) for x in r]]
    low = [(x, 2.7 + 0.8 * (1 - (x / 17.5) ** 2)) for x in r[::-1][:-1]]
    return Part("crystal").add("glass", lathe([*low, *top], 200, soft=20))


def back():
    p = Part("back")
    p.add(
        "case",
        lathe(
            [(15.05, -6.5), (15.35, -7.0), (15.9, -7.26), (16.1, -7.3), (16.1, -5.2), (15.05, -5.2)],
            260,
            soft=35,
        ),
    )
    p.add("case-brushed", lathe([(16.1, -7.3), (18.35, -7.3), (18.35, -5.2), (16.1, -5.2)], 260))
    p.add(
        "case",
        lathe([(18.35, -7.3), (18.75, -7.12), (18.95, -6.7), (18.95, -5.2), (18.35, -5.2)], 260, soft=40),
    )
    a = arc_word("LAMHA   40 MM   SAPPHIRE", 1.3, 16.75, spacing=0.16, middle=90)
    b = arc_word("TWENTY-ONE JEWELS   28 800", 1.3, 17.65, inwards=True, spacing=0.16)
    p.add("engraved", flat(unary_union([a, b]), 0).turned(180, "y").moved(z=-7.304))
    glass = Part("back-glass").add(
        "glass", lathe([(0, -6.95), (15.2, -6.95), (15.35, -6.8), (15.35, -6.5), (0, -6.5)], 160)
    )
    return [p, glass]


def strap_line(s, start, bend):
    """The strap seen from the side: where it is and which way it goes after s mm."""
    s = np.asarray(s, float)
    fine = np.linspace(0, max(float(np.max(s)), 1e-6), 600)
    way = np.radians(start + bend * (1 - np.exp(-((fine / 46.0) ** 1.35))))
    dy, dz = np.cos(way), -np.sin(way)
    h = np.diff(fine, prepend=0)
    y, z = np.cumsum(dy * h), np.cumsum(dz * h)
    return np.interp(s, fine, y), np.interp(s, fine, z), np.interp(s, fine, way)


def strap(long, name, side, holes=False):
    p = Part(name)
    y0, z0 = 19.75, -4.3
    place = lambda q: [float(v[1]) for v in strap_line(np.array([0.0, q]), 14, 108)]
    ends = np.array([0, 0.15, 0.45, 0.9])
    s = np.concatenate([ends, np.linspace(1.6, long - 1.6, 60), long - ends[::-1]])
    y, z, way = strap_line(s, 14, 108)
    a = np.linspace(0, TAU, 44, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    rows = []
    wide_at = lambda q: 19.7 - 2.6 * np.clip(q / 70, 0, 1)
    thick_at = lambda q: 2.3 + 1.7 * np.exp(-((q / 22) ** 2))
    for q, yy, zz, w in zip(s, y, z, way):
        wide, thick = wide_at(q), thick_at(q)
        if holes and q > long - 13:  # the point
            u = (q - (long - 13)) / 13
            wide *= math.sqrt(max(1 - u**2.6, 0.0004))
        end = min(q, 1.1) / 1.1 if q < 1.1 else (min(long - q, 0.9) / 0.9 if long - q < 0.9 else 1)
        thick *= math.sqrt(max(1 - (1 - end) ** 2, 0.02))
        x = wide / 2 * np.sign(ca) * np.abs(ca) ** 0.3
        h = thick / 2 * np.sign(sa) * np.abs(sa) ** 0.62
        h = np.where(h > 0, h * (1 - 0.12 * (2 * x / wide) ** 4), h)
        rows.append(np.stack([x, yy + h * math.sin(w), zz + h * math.cos(w)], 1))
    rows = np.array(rows)
    m = skin(rows[:, ::-1])
    p.add("leather", m)
    # the seam
    step, length = 3.05, 2.25
    last = long - (14 if holes else 3)
    b = np.linspace(-math.pi / 2, math.pi / 2, 6)
    capsule = lathe(
        [(0.2 * math.cos(t), (length / 2 - 0.2) * np.sign(t) + 0.2 * math.sin(t)) for t in b], 8, soft=80
    ).turned(-90, "x")
    for q in np.arange(5.5, last, step):
        yy, zz, w = place(q)
        for sx in (1, -1):
            x = sx * (wide_at(q) / 2 - 1.75)
            up = thick_at(q) / 2 * 0.985
            t = capsule.turned(sx * 5).turned(-math.degrees(w), "x")
            p.add("stitch", t.moved(x, yy + up * math.sin(w), zz + up * math.cos(w)))

    def across(q, mesh):
        yy, zz, w = place(q)
        return mesh.turned(-math.degrees(w), "x").moved(0, yy, zz)

    if holes:
        for i in range(6):
            q = long - 24 - 6.5 * i
            p.add("hole", across(q, flat(circle(0.62, n=24), thick_at(q) / 2 + 0.05)))
    else:
        for q, extra in ((long - 9, 0.55), (long - 19, 0.5)):
            w, t = wide_at(q) / 2 + 0.75, thick_at(q) / 2 + 1.5
            loop = lambda k: np.stack(
                [
                    (w + k) * np.sign(ca) * np.abs(ca) ** 0.35,
                    np.zeros_like(ca),
                    (t + k) * np.sign(sa) * np.abs(sa) ** 0.5,
                ],
                1,
            )
            band = [
                loop(-0.6) + [0, -2.3, 0],
                loop(-0.15) + [0, -2.45, 0],
                loop(0) + [0, -2.1, 0],
                loop(0.08) + [0, 0, 0],
                loop(0) + [0, 2.1, 0],
                loop(-0.15) + [0, 2.45, 0],
                loop(-0.6) + [0, 2.3, 0],
            ]
            p.add("leather", across(q, skin(np.array(band)[:, ::-1])))
        frame = fillet(box(-11.2, -1.3, 11.2, 9.2), outside=2.2).difference(
            fillet(box(-9.0, 0.5, 9.0, 7.0), outside=0.9)
        )
        p.add("case", across(long, pillow(frame, -1.0, 1.0, 0.6).moved(0, 0.2, 0.3)))
        tongue = Polygon([(-0.75, -0.6), (0.75, -0.6), (0.6, 8.4), (-0.6, 8.4)])
        p.add("case", across(long, pillow(fillet(tongue, outside=0.4), 0.6, 1.9, 0.4)))
    for material, meshes in p.meshes.items():
        moved = [q.moved(0, y0, z0) for q in meshes]
        p.meshes[material] = [q if side > 0 else q.turned(180) for q in moved]
    return p


def all_parts():
    return [
        case(),
        crown(),
        bezel(),
        crystal(),
        *back(),
        dial(),
        *marks(),
        *hands(),
        *motion_works(),
        main_plate(),
        *train(),
        *seconds_drive(),
        bridges(),
        rotor(),
        strap(72, "strap-short", 1),
        strap(98, "strap-long", -1, holes=True),
    ]


if __name__ == "__main__":
    total = 0
    for p in all_parts():
        n = {m: sum(len(x.f) for x in ms) for m, ms in p.meshes.items()}
        total += sum(n.values())
        print(f"{p.name:16s}{sum(n.values()):8d}", n)
    print("triangles", total)
