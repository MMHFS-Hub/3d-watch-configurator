"""Where every wheel stands, how many teeth it has and how the teeth meet.

The train, from the spring to the balance:

    barrel 80 -> centre 10 | 80 -> third 10 | 75 -> fourth 10 | 96 -> escape 8 | 20 teeth
    third 75 -> seconds 10      (the hand in the middle)
    cannon 10 -> minute wheel 30 | 8 -> hour wheel 32

Centre wheel: one turn an hour. Fourth wheel: one turn a minute.
Escape wheel: 12 turns a minute x 20 teeth x 2 = 480 beats a minute, 8 a second.
"""

import math

import numpy as np

from shapes import TAU, polar

# teeth of the wheel, leaves of the pinion, size of a tooth (module)
PAIRS = {
    "barrel-centre": (80, 10, 0.15),
    "centre-third": (80, 10, 0.11),
    "third-fourth": (75, 10, 0.10),
    "third-seconds": (75, 10, None),
    "fourth-escape": (96, 8, 0.08),
    "cannon-minute": (30, 10, 0.11),
    "minute-hour": (32, 8, 0.11),
}
ESCAPE_TEETH = 20
ESCAPE_RADIUS = 2.6
STONE_ANGLE = 22.5  # half of the angle between the two ruby stones: 2.5 teeth / 2
BALANCE_TO_FORK = 3.5


def distance(pair):
    wheel, pinion, module = PAIRS[pair]
    return module * (wheel + pinion) / 2


def positions():
    centre, balance = np.zeros(2), np.array([0.0, -8.0])
    fork = balance + polar(BALANCE_TO_FORK, 150)
    escape = fork + polar(ESCAPE_RADIUS / math.cos(math.radians(STONE_ANGLE)), 161)
    third = polar(distance("centre-third"), 165)
    # the fourth wheel touches both the escape pinion and the third wheel
    way = third - escape
    d = np.linalg.norm(way)
    r1, r2 = distance("fourth-escape"), distance("third-fourth")
    along = (r1**2 - r2**2 + d**2) / (2 * d)
    side = math.sqrt(r1**2 - along**2)
    u = way / d
    fourth = escape + u * along + np.array([-u[1], u[0]]) * side
    PAIRS["third-seconds"] = (75, 10, 2 * np.linalg.norm(third) / 85)
    return {
        "centre": centre,
        "balance": balance,
        "fork": fork,
        "escape": escape,
        "third": third,
        "fourth": fourth,
        "barrel": polar(distance("barrel-centre"), 24),
        "minute": polar(distance("cannon-minute"), 38),
    }


AT = positions()

# from which side the crescent window is open, and the two circles that make it
WINDOW_SIDE = 225
WINDOW_OUTER = 12.6
WINDOW_SHIFT = 11.5
WINDOW_INNER = 14.7

# heights: the front of the main plate is at -0.6, the dial on top of it ends at 0.85
DIAL = (0.45, 0.85)
PLATE = (-1.5, -0.6)
BRIDGES = (-4.8, -3.9)


def pinion_turn(wheel_at, pinion_at, wheel_teeth, pinion_teeth, wheel_turn=0.0):
    """The angle (in degrees) at which a pinion's gap stands before a wheel's tooth."""
    way = np.asarray(pinion_at) - np.asarray(wheel_at)
    line = math.atan2(way[1], way[0])
    pw, pp = TAU / wheel_teeth, TAU / pinion_teeth
    tooth = ((line - math.radians(wheel_turn)) / pw) % 1
    return math.degrees(line + math.pi - pp * (0.5 - tooth))
