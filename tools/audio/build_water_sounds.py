"""The robot in the sea and in the plants (static/audio/water): steps in the
shallows, splashes, the dive, bubbles, the propeller, the sea from below, and
the leaves and grass it brushes. Cut from public domain recordings; their names
and authors are in static/audio/water/README.md.

    python tools/audio/build_water_sounds.py <folder with the recordings, by number: 861369.mp3 ...>

Needs numpy and ffmpeg. The same seed gives the same sounds."""
import json
import sys
from pathlib import Path

import numpy as np

import build_forest_sounds as forest
from build_forest_sounds import SR, loudest, noise, shaped, swell

ROOT = Path(__file__).resolve().parents[2]
forest.OUT = ROOT / "static/audio/water"
GAP = 0.15
# What a phone's speaker gives back is above some 180 Hz, and what hisses is
# above 5 kHz: water is kept between the two, round and close.
SOFT = [(60, -30), (150, -4), (300, 1), (900, 2), (2400, 0), (4500, -5), (8000, -14), (14000, -30)]
BODY = [(60, -24), (130, 0), (400, 2), (1500, 0), (4000, -5), (9000, -16), (15000, -30)]
LEAF = [(120, -40), (350, -8), (1200, 0), (4000, 0), (7500, -6), (12000, -16), (16000, -30)]
BLADE = [(150, -40), (500, -10), (1500, 0), (4000, 0), (7000, -8), (11000, -20), (16000, -36)]
DEEP = [(50, -34), (120, -9), (220, 0), (600, 2), (1500, 0), (3500, -10), (8000, -34)]

# name: recordings and where to cut them (start, length), the colour, attack,
# release, loudness. Every cut is a take of its own, none is used twice.
CUTS = {
    "wade": ([("861369", 0.70, 0.46), ("861369", 1.24, 0.46), ("861369", 1.80, 0.44), ("861369", 2.32, 0.46), ("861369", 2.84, 0.48), ("861369", 3.42, 0.5), ("861369", 6.16, 0.5), ("861369", 6.76, 0.48),
              ("265582", 3.24, 0.4), ("265582", 8.70, 0.5), ("265582", 9.26, 0.5), ("265582", 10.54, 0.5)], SOFT, 0.012, 0.2, -23),
    "plop": ([("207371", 1.17, 0.66), ("207371", 3.23, 0.7), ("207371", 5.37, 0.7), ("207371", 7.65, 0.8), ("207371", 9.73, 0.7), ("207371", 11.37, 0.72)], BODY, 0.004, 0.3, -20),
    "splash": ([("207371", 14.77, 1.15), ("207371", 17.11, 1.2), ("207371", 19.65, 1.15), ("207371", 24.29, 1.2), ("207371", 26.85, 1.1)], BODY, 0.004, 0.5, -18),
    "plunge": ([("398032", 0.0, 1.2), ("398039", 0.0, 1.4)], BODY, 0.003, 0.5, -15),
    "dive": ([("852167", 0.95, 2.3), ("852167", 9.4, 2.3), ("852167", 17.9, 2.3), ("852167", 43.2, 2.3)], DEEP, 0.05, 1.3, -18),
    "bubbles": ([("539823", 0.58, 0.64), ("539823", 1.24, 0.95), ("539823", 2.1, 0.9), ("539823", 3.02, 0.78), ("539823", 3.8, 0.6), ("882270", 0.1, 0.9), ("882270", 1.3, 0.95)], DEEP, 0.03, 0.25, -23),
    "bush": ([("559082", 0.0, 1.0), ("559082", 1.78, 1.05), ("559082", 5.46, 0.95), ("559082", 7.0, 1.0), ("559082", 8.54, 1.0), ("559082", 11.52, 0.95), ("106114", 0.08, 0.7), ("106114", 0.95, 0.75)], LEAF, 0.05, 0.35, -22),
    "grass": ([("384399", 2.4, 0.56), ("384399", 3.08, 0.46), ("384399", 3.74, 0.46), ("384399", 4.32, 0.4), ("384399", 5.0, 0.6), ("384399", 7.36, 0.56), ("384399", 8.04, 0.48), ("384399", 10.28, 0.6)], BLADE, 0.05, 0.22, -25),
}


def read(folder, number, cache={}):
    if number not in cache:
        cache[number] = forest.read(folder / f"{number}.mp3").mean(axis=1)
    return cache[number]


def tamed(x, loud):
    """As loud as it is asked to be, its needles rounded off."""
    for _ in range(3):
        x = x * 10 ** ((loud - loudest(x)) / 20)
        x = 0.5 * np.tanh(x / 0.5)
    return x


def seamless(x, seconds, blend=1.5):
    """A stretch of a recording that runs into its own start."""
    n, b = round(seconds * SR), round(blend * SR)
    out = x[:n].copy()
    k = np.linspace(0, 1, b)
    out[:b] = out[:b] * np.sqrt(k) + x[n:n + b] * np.sqrt(1 - k)
    return out


def wrapped(x, curve):
    """`shaped` on a loop, with no seam."""
    return shaped(np.concatenate([x, x, x]), curve)[len(x):2 * len(x)]


def even(x, seconds=1.2, amount=0.75):
    """The swells of a loop brought closer together."""
    w = round(seconds * SR)
    total = np.cumsum(np.concatenate([x[-w:], x, x[:w]]) ** 2)
    power = np.maximum(0, total[w + w // 2:][:len(x)] - total[w // 2:][:len(x)]) / w
    return x / (power + 1e-9) ** (amount / 2)


def deep(folder):
    """The sea from below: waves that roll over, far off."""
    x = even(seamless(read(folder, "705058")[round(0.2 * SR):], 20), 0.3, 0.8)
    return tamed(wrapped(x, [(60, -30), (150, -6), (300, 0), (700, 3), (1600, 2), (3000, -6), (7000, -30)]), -27)


def propeller(folder):
    """Two feet that whirl: real bubbles, chopped by the blades, over a small
    purr. Whole turns, so that the loop closes."""
    seconds, turns = 6, 84
    n = seconds * SR
    t = np.arange(n) / SR
    water = even(seamless(read(folder, "852478")[round(0.3 * SR):], seconds, 0.6), 0.4, 0.8)
    water = wrapped(water, [(80, -30), (250, 0), (900, 3), (2500, 2), (5000, -10), (9000, -34)])
    foam = wrapped(noise(seconds)[:n], [(300, -30), (900, -4), (2000, 0), (4000, -8), (9000, -32)])
    drift = 0.35 * np.sin(2 * np.pi * t / seconds * 2) + 0.2 * np.sin(2 * np.pi * t / seconds * 5 + 1)
    turn = 2 * np.pi * turns / seconds * t + drift * 2
    blade = (0.5 + 0.5 * np.cos(turn)) ** 1.6
    purr = sum(g * np.sin(k * 8 * turn + p) for k, g, p in ((1, 0.8, 0), (2, 1, 1), (3, 0.4, 2), (4, 0.18, 0.5)))
    unit = lambda v: v / np.sqrt(np.mean(v ** 2))
    return tamed(unit(water) * (0.35 + 0.65 * blade) + 0.42 * unit(foam) * blade + 0.2 * unit(purr) * (0.5 + 0.5 * blade), -23)


def main():
    folder = Path(sys.argv[1])
    forest.OUT.mkdir(parents=True, exist_ok=True)
    info = {}
    forest.loop("deep", deep(folder), "56k", info)
    forest.loop("propeller", propeller(folder), "64k", info)
    gap = np.zeros(round(GAP * SR))
    track, table, at = [gap], {}, len(gap)
    for name, (cuts, colour, attack, release, loud) in CUTS.items():
        for number, start, length in cuts:
            x = read(folder, number)[round(start * SR):round((start + length) * SR)]
            n = len(x)
            x = shaped(np.concatenate([x, np.zeros(SR // 10)]), colour)[:n]
            x = tamed(x * swell(n, attack, min(release, length * 0.6)), loud)
            table.setdefault(name, []).append([round(at / SR, 4), round(n / SR, 4)])
            track += [x, gap]
            at += n + len(gap)
    forest.write("bits.mp3", np.concatenate(track), "64k")
    rows = ",\n".join(f" {name}:{json.dumps(spots, separators=(',', ':'))}" for name, spots in table.items())
    loops = ",".join(f"{name}:{seconds}" for name, seconds in info.items())
    (ROOT / "static/js/water-sound-map.js").write_text(f"// Written by tools/audio/build_water_sounds.py: how long each loop runs and\n// where each short sound is in bits.mp3 ([start, length] in seconds).\nexport const EDGE={forest.EDGE},LOOPS={{{loops}}};\nexport const BITS={{\n{rows},\n}};\n", newline="\n")


if __name__ == "__main__":
    main()
