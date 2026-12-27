"""Checks the movement with the real outlines: do the teeth meet without going through each other?

Run it with:  python3 model/check.py
"""

import sys

import numpy as np
from shapely import affinity
from shapely.ops import unary_union

import escapement
from layout import AT, ESCAPE_TEETH, PAIRS
from parts import pinion_leaves, turn_for, wheel_teeth

# pair: (wheel stands at, pinion stands at)
MEETINGS = {
    "barrel-centre": ("barrel", "centre"),
    "centre-third": ("centre", "third"),
    "third-fourth": ("third", "fourth"),
    "third-seconds": ("third", "centre"),
    "fourth-escape": ("fourth", "escape"),
    "cannon-minute": ("minute", "centre"),
    "minute-hour": ("centre", "minute"),
}
TOO_MUCH = 0.0004  # square millimetres: less than a hair's edge
FAR = 0.05  # millimetres


def placed(shape, at, turn=0.0):
    return affinity.translate(affinity.rotate(shape, turn, origin=(0, 0)), *at)


def gears():
    good = True
    for pair, (a, b) in MEETINGS.items():
        z, p, _ = PAIRS[pair]
        wheel = wheel_teeth(pair)
        pinion = pinion_leaves(pair, turn_for(pair, a, b))
        overlap, gap = 0.0, 0.0
        for part in np.linspace(0, 1, 41):
            turn = part * 360 / z
            one, two = placed(wheel, AT[a], turn), placed(pinion, AT[b], -turn * z / p)
            overlap = max(overlap, one.intersection(two).area)
            gap = max(gap, one.distance(two))
        ok = overlap < TOO_MUCH and gap < FAR
        good &= ok
        print(f"{'ok ' if ok else 'BAD'} {pair:15s} overlap {overlap:.5f} mm2, widest gap {gap:.3f} mm")
    return good


def ticking():
    """One whole tooth of the escape wheel, forwards and backwards of the fork."""
    starts, tables = escapement.solve(65)
    teeth = placed(escapement.escape_teeth(starts[0]), AT["escape"])
    stones = unary_union(escapement.stones())
    e, f = tuple(AT["escape"]), tuple(AT["fork"])
    worst, turned = 0.0, 0.0
    for way, table in zip((1, -1), tables):
        for angle, w in zip(np.linspace(way * escapement.SWING, -way * escapement.SWING, len(table)), table):
            wheel = affinity.rotate(teeth, turned + w, origin=e)
            worst = max(worst, wheel.intersection(affinity.rotate(stones, angle, origin=f)).area)
        turned += table[-1]
    ok = worst < TOO_MUCH and abs(turned - 360 / ESCAPE_TEETH) < 0.05
    print(
        f"{'ok ' if ok else 'BAD'} {'ticking':15s} overlap {worst:.5f} mm2, wheel turned {turned:.2f} of {360 / ESCAPE_TEETH:.2f} degrees"
    )
    return ok


if __name__ == "__main__":
    results = [gears(), ticking()]
    sys.exit(0 if all(results) else 1)
