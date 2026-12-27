"""The part that ticks: escape wheel, fork and balance.

The fork lets the escape wheel go by half a tooth at a time. How far the wheel
can turn at every position of the fork is not guessed: it is found here by
moving the real outlines against each other until they touch.
"""

import math

import numpy as np
from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

from layout import AT, BALANCE_TO_FORK, ESCAPE_RADIUS, ESCAPE_TEETH, STONE_ANGLE
from shapes import arm, circle, fillet, polar

R = ESCAPE_RADIUS
SWING = 6.3  # degrees the fork moves to each side
PIN = 0.75  # distance of the ruby pin from the middle of the balance
TOOTH_IN = 0.066  # the front corner of a tooth stands this much lower than its heel
STONE_WIDE = 0.25
STONE_CUT = 0.103

_line = AT["fork"] - AT["escape"]
LINE = math.degrees(math.atan2(_line[1], _line[0]))  # from the escape wheel to the fork


def escape_teeth(turn=0.0):
    """Outline of the escape wheel. It turns counter-clockwise, seen from the front."""
    step = 360 / ESCAPE_TEETH
    pts = []
    for i in range(ESCAPE_TEETH):
        a = turn - i * step
        pts += [
            polar(1.95, a - 6.0),
            polar(R - TOOTH_IN, a),
            polar(R, a - 2.7),
            polar(R - 0.12, a - 4.1),
            polar(2.24, a - 7.2),
            polar(2.02, a - 11.5),
            polar(1.90, a - 15.0),
            polar(1.89, a - 20.0),
        ]
    return Polygon(pts[::-1])


def stones():
    """The two ruby stones, with the fork in the middle of its swing."""
    e, out = AT["escape"], []
    for side in (-1, 1):
        u = polar(1, LINE + side * STONE_ANGLE)
        t = np.array([-u[1], u[0]])  # the way the teeth move
        corner = lambda s, r: e + u * r + t * s
        lock, leave = 2.600, 2.600 - STONE_CUT
        w = STONE_WIDE / 2
        out.append(Polygon([corner(-w, lock), corner(w, leave), corner(w, 3.42), corner(-w, 3.42)]))
    return out


def fork_angle(balance):
    """The angle of the fork when the balance stands at `balance` (degrees)."""
    b = math.radians(balance)
    if abs(b) < math.radians(24.5):
        return -math.degrees(math.atan2(PIN * math.sin(b), BALANCE_TO_FORK - PIN * math.cos(b)))
    return -math.copysign(SWING, b)


def solve(samples=65):
    """How far the escape wheel turns while the fork goes from one side to the other."""
    e, f = AT["escape"], AT["fork"]
    pair = unary_union(stones())
    tables, starts = [], []
    fine = 0.02
    teeth = affinity.translate(escape_teeth(), *e)

    def touches(w, stone):
        return affinity.rotate(teeth, w, origin=tuple(e)).intersection(stone).area > 2e-7

    for way in (1, -1):
        angles = np.linspace(way * SWING, -way * SWING, samples)
        first = affinity.rotate(pair, angles[0], origin=tuple(f))
        w = 0.0
        while touches(w, first):
            w += fine
        while not touches(w + fine, first):
            w += fine
        starts.append(w)
        turns = []
        for a in angles:
            s = affinity.rotate(pair, a, origin=tuple(f))
            if touches(w, s):
                while touches(w, s):
                    w -= fine  # the stone pushes the wheel back a little
            else:
                while not touches(w + fine, s) and w - starts[-1] < 12:
                    w += fine
            turns.append(w - starts[-1])
        tables.append(turns)
    return starts, tables


def fork_body():
    """The steel of the fork, around its own middle, in the middle of its swing."""
    f, e = AT["fork"], AT["escape"]
    to_balance = AT["balance"] - f
    u = to_balance / np.linalg.norm(to_balance)
    s = np.array([-u[1], u[0]])
    middle = circle(0.36, n=40)
    lever = arm((0, 0), u * 2.35, 0.42, 0.26)
    notch_at = BALANCE_TO_FORK - PIN
    horns = Polygon(
        [
            u * 2.2 - s * 0.16,
            u * 2.50 - s * 0.36,
            u * 3.02 - s * 0.40,
            u * 3.02 + s * 0.40,
            u * 2.50 + s * 0.36,
            u * 2.2 + s * 0.16,
        ]
    )
    slot = Polygon(
        [
            u * (notch_at - 0.20) - s * 0.105,
            u * 3.2 - s * 0.105,
            u * 3.2 + s * 0.105,
            u * (notch_at - 0.20) + s * 0.105,
        ]
    )
    cup = circle(PIN - 0.20, *(u * BALANCE_TO_FORK), n=48)
    arms = []
    for stone in stones():
        c = np.array(affinity.translate(stone, -f[0], -f[1]).centroid.coords[0])
        away = c + e * 0 + (c - (e - f)) / np.linalg.norm(c - (e - f)) * 0.22
        arms += [arm((0, 0), away, 0.40, 0.34), circle(0.30, *away, n=32)]
    body = unary_union([middle, lever, horns, *arms]).difference(unary_union([slot, cup]))
    for stone in stones():
        body = body.difference(affinity.translate(stone, -f[0], -f[1]).buffer(0.004, join_style="mitre"))
    return fillet(body, inside=0.10)


if __name__ == "__main__":
    starts, tables = solve()
    for s, t in zip(starts, tables):
        print("start %.2f  end %.2f  lowest %.2f" % (s, t[-1], min(t)), [round(x, 2) for x in t[::6]])
    print("sum of both swings", round(tables[0][-1] + tables[1][-1], 2), "of", 360 / ESCAPE_TEETH)
    print("second start - first start", round((starts[1] - starts[0]) % 18, 2))
