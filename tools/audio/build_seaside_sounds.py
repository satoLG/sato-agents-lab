"""The sounds of the house by the sea (static/audio/seaside), drawn here from
nothing, sample by sample: the surf on the cove, the open sea, gulls, a wooden
floor, sand. Wind in the leaves, birds, the night and the fire in the stove
are the forest's own (static/audio/forest).

    python tools/audio/build_seaside_sounds.py

Needs numpy and ffmpeg. The same seed gives the same sounds."""
import json
import math
from pathlib import Path

import numpy as np

import build_forest_sounds as forest
from build_forest_sounds import SR, band, circular, level, noise, place, rng, shaped, slow, swell, tone

ROOT = Path(__file__).resolve().parents[2]
forest.OUT = ROOT / "static/audio/seaside"


# ---- the sea ---------------------------------------------------------------
def wash(seconds, size):
    """One wave on the sand: it heaves up, folds over and runs up the beach,
    then drains back through the grains, fizzing."""
    n = round(seconds * SR)
    t = np.arange(n) / n
    out = np.zeros((n, 2))
    for side in range(2):
        heave = shaped(noise(seconds)[:n], [(25, -30), (55, 0), (180, 0), (500, -22), (2000, -50)]) * np.exp(-((t - 0.24) / 0.12) ** 2)
        fold = shaped(noise(seconds)[:n], [(60, -30), (220, -3), (700, 0), (1800, -5), (5000, -16), (12000, -34)]) * np.where(t < 0.3, np.exp(-((t - 0.3) / 0.075) ** 2), np.exp(-(t - 0.3) / 0.13))
        run = shaped(noise(seconds)[:n], [(300, -40), (1200, -10), (3200, 0), (7500, -3), (14000, -20)]) * np.clip((t - 0.28) / 0.1, 0, 1) * np.exp(-np.maximum(0, t - 0.38) / 0.2)
        fizz = band(noise(seconds)[:n] * (rng.random(n) > 0.86), 3500, 11000) * np.clip((t - 0.42) / 0.14, 0, 1) * np.clip((1 - t) / 0.3, 0, 1) ** 1.3
        x = 0.42 * unit(heave) + 0.9 * unit(fold) + 0.62 * unit(run) + 0.14 * unit(fizz)
        out[:, side] = x * np.minimum(1, t / 0.08) * np.minimum(1, (1 - t) / 0.12)
    return out * size


def unit(x):
    return x / np.abs(x).max()


def add_wide(track, at, x):
    i = (round(at * SR) + np.arange(len(x))) % len(track)
    np.add.at(track, i, x)


def surf():
    """Four waves, none like another, over the murmur of the next ones."""
    seconds = 27
    track = np.zeros((seconds * SR, 2))
    for at, length, size in ((0.4, 8.2, 0.8), (6.9, 9.4, 1.0), (14.1, 7.6, 0.62), (19.8, 9.0, 0.9)):
        add_wide(track, at, wash(length, size))
    n = len(track)
    for side in range(2):
        murmur = shaped(circular(noise(seconds + 3), seconds), [(40, -20), (110, 0), (420, -4), (1500, -16), (6000, -34)])
        track[:, side] += unit(murmur) * 0.16 * (0.6 + 0.4 * slow(n, 0.3))
    return level(track, -23)


def sea():
    """The open sea from the top of the hill: a long breath, no single wave."""
    seconds = 24
    n = seconds * SR
    out = np.zeros((n, 2))
    breath = 0.45 + 0.55 * slow(n, 0.17)
    for side in range(2):
        low = shaped(circular(noise(seconds + 3), seconds), [(30, -26), (80, 0), (300, -3), (900, -14), (4000, -40)])
        high = shaped(circular(noise(seconds + 3), seconds), [(400, -30), (1400, -8), (3000, 0), (6000, -8), (12000, -30)])
        out[:, side] = unit(low) * breath + 0.22 * unit(high) * breath ** 2 * (0.7 + 0.3 * slow(n, 0.5))
    return level(out, -27)


# ---- short ones --------------------------------------------------------------
def gull():
    """A gull far overhead: a few falling cries, the first the longest."""
    parts = []
    base = rng.uniform(0.92, 1.08)
    for k in range(rng.integers(2, 6)):
        length = (0.42 if k == 0 else 0.26) * rng.uniform(0.85, 1.15)
        n = round(length * SR)
        t = np.linspace(0, 1, n)
        line = base * np.interp(t, [0, 0.14, 0.45, 1], [820, 1330, 1210, 760]) * (1 + 0.012 * np.sin(2 * math.pi * 31 * np.arange(n) / SR))
        parts += [tone(line, (1, 0.62, 0.34, 0.2, 0.1), 0.22) * swell(n, 0.03, 0.12) * (1 - 0.1 * k), np.zeros(round(rng.uniform(0.08, 0.2) * SR))]
    return np.concatenate(parts)


def plank():
    """A light step on floorboards: a knock, the board's own low note, a scuff."""
    n = round(0.3 * SR)
    t = np.arange(n) / SR
    low = rng.uniform(105, 150)
    knock = sum(g * np.sin(2 * math.pi * f * t) * np.exp(-t / d) for f, g, d in ((low, 1, 0.045), (low * 2.3, 0.5, 0.025), (low * 4.1, 0.28, 0.012)))
    scuff = band(noise(0.3)[:n], 600, 3800) * swell(n, 0.05, 0.16) * 0.12
    return knock * np.minimum(1, t / 0.0025) + scuff


def sand():
    """Dry sand giving way: a soft, dull crunch."""
    n = round(rng.uniform(0.3, 0.4) * SR)
    x = band(noise(0.45)[:n], 500, 3600) * swell(n, 0.09, 0.22) * (0.55 + 0.45 * slow(n, 38))
    grains = band(noise(0.45)[:n] * (rng.random(n) > 0.985), 1800, 7000) * swell(n, 0.06, 0.2)
    return unit(x) * 0.8 + unit(grains) * 0.28


def sill():
    """The old house settling."""
    return forest.creak() * 0.8


# ---- what one can touch ----------------------------------------------------------
def ring(seconds, partials, attack=0.0015):
    """Something struck: (pitch, loudness, seconds to die) of each of its notes."""
    n = round(seconds * SR)
    t = np.arange(n) / SR
    out = sum(g * np.sin(2 * math.pi * f * rng.uniform(0.98, 1.02) * t + rng.uniform(0, 1)) * np.exp(-t / d) for f, g, d in partials)
    return out * np.minimum(1, t / attack)


def onto(track, at, x, gain=1.0):
    i = round(at * SR)
    x = x[: len(track) - i]
    track[i:i + len(x)] += x * gain
    return track


def latch():
    """The tongue of a lock: two small clicks of brass."""
    out = np.zeros(round(0.12 * SR))
    for at, gain in ((0, 0.7), (rng.uniform(0.035, 0.05), 1)):
        onto(out, at, ring(0.06, ((2300, 1, 0.006), (3650, 0.6, 0.004), (900, 0.6, 0.008))) + 0.5 * band(noise(0.06), 1500, 7000)[: round(0.06 * SR)] * np.exp(-np.arange(round(0.06 * SR)) / SR / 0.004), gain)
    return unit(out)


def door_creak():
    """A dry hinge: a stick and slip that climbs and falls."""
    n = round(rng.uniform(0.5, 0.75) * SR)
    t = np.linspace(0, 1, n)
    base = rng.uniform(210, 290)
    line = base * np.interp(t, [0, 0.3, 0.7, 1], [0.8, 1.25, 1.1, 0.7]) * (1 + 0.05 * slow(n, 9, -1, 1))
    x = tone(line, (0.5, 1, 0.7, 0.5, 0.35, 0.3, 0.2), 0.35)
    return band(x, 380, 4200) * swell(n, 0.08, 0.25) * (0.35 + 0.65 * slow(n, 26))


def door_open():
    """The latch lets go, the hinge complains a little, the air moves."""
    out = np.zeros(round(0.95 * SR))
    onto(out, 0, latch(), 0.8)
    onto(out, 0.02, ring(0.2, ((150, 1, 0.03), (340, 0.4, 0.02))), 0.45)
    onto(out, 0.12, unit(door_creak()), 0.3)
    n = round(0.7 * SR)
    onto(out, 0.08, unit(band(noise(0.7)[:n], 150, 900) * swell(n, 0.2, 0.4)), 0.16)
    return out


def door_shut():
    """A heavy leaf falls into its frame: the thump, the boards, the latch."""
    out = np.zeros(round(0.6 * SR))
    onto(out, 0, ring(0.5, ((78, 1, 0.07), (122, 0.8, 0.06), (245, 0.5, 0.035), (410, 0.3, 0.022))), 1)
    onto(out, 0, unit(band(noise(0.1), 300, 2600)[: round(0.08 * SR)] * np.exp(-np.arange(round(0.08 * SR)) / SR / 0.014)), 0.45)
    onto(out, rng.uniform(0.03, 0.045), latch(), 0.5)
    onto(out, 0.13, ring(0.2, ((165, 1, 0.03), (390, 0.4, 0.02))), 0.14)
    return out


def glass(seconds, size):
    """Panes trembling in their putty."""
    out = np.zeros(round(seconds * SR))
    for _ in range(size):
        onto(out, rng.uniform(0, seconds * 0.7), ring(0.09, ((rng.uniform(1900, 2500), 1, 0.012), (rng.uniform(3300, 4300), 0.6, 0.009), (rng.uniform(5200, 6400), 0.3, 0.006))), rng.uniform(0.3, 1))
    return unit(out)


def slide():
    """A glass door on its rail: small wheels that roll over the joints."""
    n = round(0.95 * SR)
    t = np.linspace(0, 1, n)
    pace = np.interp(t, [0, 0.16, 0.55, 1], [0, 1, 0.8, 0.12])
    roll = shaped(noise(1)[:n], [(50, -20), (130, 0), (420, -4), (1300, -13), (5000, -30)]) * pace * (0.7 + 0.3 * np.sin(2 * math.pi * np.cumsum(5 + 17 * pace) / SR))
    hiss = band(noise(1)[:n], 1800, 6500) * pace ** 2
    out = unit(roll) + 0.13 * unit(hiss)
    onto(out, 0.02, glass(0.8, 9), 0.11)
    for at in (0.2, 0.38, 0.6):
        onto(out, at + rng.uniform(-0.02, 0.02), ring(0.1, ((180, 1, 0.018), (520, 0.4, 0.01))), 0.3)
    return out


def slide_stop():
    """It comes up against the stop, and the panes answer."""
    out = np.zeros(round(0.4 * SR))
    onto(out, 0, ring(0.3, ((112, 1, 0.045), (230, 0.6, 0.03), (560, 0.3, 0.014))))
    onto(out, 0.005, glass(0.3, 7), 0.2)
    return out


def curtain():
    """Rings that run along a wooden rod, and the cloth after them."""
    n = round(1.05 * SR)
    t = np.linspace(0, 1, n)
    pace = np.interp(t, [0, 0.12, 0.5, 1], [0, 1, 0.7, 0])
    out = unit(shaped(noise(1.1)[:n], [(200, -24), (700, -4), (2200, 0), (6000, -8), (12000, -24)]) * pace * (0.75 + 0.25 * slow(n, 12))) * 0.6
    for k in range(16):
        at = 0.03 + 0.82 * (k / 16) ** 1.15 + rng.uniform(-0.012, 0.012)
        onto(out, at, ring(0.07, ((rng.uniform(1500, 2100), 1, 0.009), (rng.uniform(3000, 3900), 0.5, 0.012), (rng.uniform(420, 560), 0.6, 0.012))), rng.uniform(0.14, 0.4))
    return out


def rustle():
    """Someone goes through the washing: a long brush of dry cotton."""
    n = round(rng.uniform(0.5, 0.7) * SR)
    x = shaped(noise(0.8)[:n], [(200, -20), (600, -3), (1700, 0), (5000, -7), (11000, -22)]) * swell(n, 0.14, 0.3) * (0.45 + 0.55 * slow(n, 17))
    return unit(x) + 0.35 * unit(shaped(noise(0.8)[:n], [(60, -8), (140, 0), (420, -14), (2000, -40)]) * swell(n, 0.1, 0.35))


def flap():
    """The wind takes a sheet: it fills, then gives a soft slap."""
    n = round(0.6 * SR)
    out = unit(shaped(noise(0.7)[:n], [(80, -10), (260, 0), (900, -6), (3500, -18)]) * swell(n, 0.22, 0.3)) * 0.5
    for at, gain in ((0.2, 1), (0.31, 0.5)):
        m = round(0.12 * SR)
        onto(out, at + rng.uniform(-0.02, 0.02), unit(band(noise(0.2)[:m], 180, 2600) * swell(m, 0.008, 0.1)), gain * 0.6)
    return out


def mail_creak():
    """A tin door on a pin."""
    n = round(0.34 * SR)
    t = np.linspace(0, 1, n)
    line = np.interp(t, [0, 0.4, 1], [780, 1240, 1010]) * (1 + 0.03 * slow(n, 22, -1, 1))
    return tone(line, (1, 0.5, 0.45, 0.2), 0.3) * swell(n, 0.05, 0.14) * (0.4 + 0.6 * slow(n, 34))


TIN = ((310, 0.8, 0.05), (690, 1, 0.07), (1130, 0.8, 0.05), (1790, 0.6, 0.04), (2680, 0.4, 0.025), (4150, 0.2, 0.014))


def mail_clank():
    """The tin door drops on its hinge, and bounces."""
    out = np.zeros(round(0.5 * SR))
    for at, gain in ((0, 1), (0.15, 0.42), (0.235, 0.18)):
        onto(out, at, ring(0.25, TIN), gain)
    return out


def mail_shut():
    """It snaps to: the tin box, hollow, and the catch."""
    out = np.zeros(round(0.4 * SR))
    onto(out, 0, ring(0.35, ((185, 1, 0.06), *TIN)))
    onto(out, 0.02, latch(), 0.35)
    return out


forest.BITS = {
    "plank": (plank, 6, -22), "sand": (sand, 6, -22), "grass": (forest.grass, 5, -20), "litter": (forest.litter, 4, -20), "foliage": (forest.foliage, 4, -18), "gravel": (forest.gravel, 4, -22),
    "glide": (forest.glide, 5, -20), "plip": (forest.plip, 4, -20), "splash": (lambda: forest.splash(False), 3, -16), "cloth": (forest.cloth, 3, -22),
    "gull": (gull, 5, -18), "sill": (sill, 2, -22),
    # What is touched. New ones go last, so that the seed leaves the others be.
    "doorOpen": (door_open, 3, -20), "doorShut": (door_shut, 3, -17), "creak": (door_creak, 3, -24),
    "slideOpen": (slide, 2, -21), "slideShut": (slide, 2, -21), "slideStop": (slide_stop, 2, -19),
    "curtain": (curtain, 3, -21), "rustle": (rustle, 4, -22), "flap": (flap, 3, -23),
    "mailCreak": (mail_creak, 2, -25), "mailClank": (mail_clank, 2, -20), "mailShut": (mail_shut, 2, -19),
}


def main():
    forest.OUT.mkdir(parents=True, exist_ok=True)
    info = {}
    forest.loop("surf", surf(), "96k", info)
    forest.loop("sea", sea(), "80k", info)
    forest.bits(info)
    table = info.pop("bits")
    rows = ",\n".join(f" {name}:{json.dumps(spots, separators=(',', ':'))}" for name, spots in table.items())
    loops = ",".join(f"{name}:{seconds}" for name, seconds in info.items())
    (ROOT / "static/js/seaside-sound-map.js").write_text(f"// Written by tools/audio/build_seaside_sounds.py: how long each loop runs and\n// where each short sound is in bits.mp3 ([start, length] in seconds).\nexport const LOOPS={{{loops}}};\nexport const BITS={{\n{rows},\n}};\n")


if __name__ == "__main__":
    main()
