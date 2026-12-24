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


forest.BITS = {
    "plank": (plank, 6, -22), "sand": (sand, 6, -22), "grass": (forest.grass, 5, -20), "litter": (forest.litter, 4, -20), "foliage": (forest.foliage, 4, -18), "gravel": (forest.gravel, 4, -22),
    "glide": (forest.glide, 5, -20), "plip": (forest.plip, 4, -20), "splash": (lambda: forest.splash(False), 3, -16), "cloth": (forest.cloth, 3, -22),
    "gull": (gull, 5, -18), "sill": (sill, 2, -22),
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
