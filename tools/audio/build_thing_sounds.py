"""What the robot holds and throws, the ball, the child, the tunnel's door, the
shrine, the way through the dark and the hilltop (static/audio/things). Cut from
public domain recordings, whose names and authors are in
static/audio/things/README.md; the child's voice, the dark and the drops are
drawn here.

    python tools/audio/build_thing_sounds.py <folder with the recordings, by number: 393807.mp3 ...>

Needs numpy and ffmpeg. The same seed gives the same sounds."""
import json
import sys
from pathlib import Path

import numpy as np

import build_forest_sounds as forest
from build_forest_sounds import SR, bubble, noise, shaped, slow, swell
from build_water_sounds import even, seamless, tamed, wrapped

ROOT = Path(__file__).resolve().parents[2]
forest.OUT = ROOT / "static/audio/things"
GAP = 0.15
rng = np.random.default_rng(1988)
# A phone's speaker gives back what is above some 180 Hz: the thuds lean on
# what they have there, and nothing is left to hiss.
SOFT = [(50, -24), (110, -8), (220, 3), (500, 4), (1300, 0), (3500, -8), (8000, -24), (15000, -40)]
PAPER = [(50, -24), (120, -6), (250, 2), (700, 2), (2500, 0), (5000, -6), (9000, -16), (15000, -34)]
SKIN = [(60, -20), (140, -2), (260, 3), (700, 3), (2000, 0), (4500, -5), (9000, -16), (15000, -34)]
AIR = [(90, -40), (260, -10), (600, 0), (1600, 4), (3500, 2), (7000, -8), (14000, -30)]
SAND = [(50, -24), (130, -4), (260, 2), (800, 2), (2600, 0), (6000, -6), (12000, -22)]
STONE = [(60, -30), (160, -4), (350, 1), (1200, 0), (3500, -6), (8000, -20), (15000, -40)]
EARTH = [(80, -30), (250, 0), (900, 2), (2500, -1), (5000, -8), (10000, -24), (16000, -40)]

# name: recordings and where the blow is heard in them, how long it is let
# ring, the colour, the release, the loudness. Every cut is a take of its own.
CUTS = {
    "cushion": ([("388035", 0.25, 0.42), ("582114", 0.19, 0.36), ("449443", 1.45, 0.34), ("449443", 9.41, 0.36), ("872227", 0.03, 0.3), ("108521", 2.77, 0.34)], SOFT, 0.2, -21),
    "book": ([("267482", 0.0, 0.34), ("267481", 0.0, 0.42), ("484906", 0.27, 0.4), ("824385", 3.85, 0.42), ("824385", 10.9, 0.44), ("871597", 91.7, 0.44), ("871597", 48.85, 0.44)], PAPER, 0.22, -19),
    "sand": ([("683788", 1.36, 0.4), ("683788", 3.46, 0.42), ("683788", 5.49, 0.4), ("683788", 7.41, 0.38), ("683788", 9.26, 0.44), ("683788", 11.0, 0.38)], SAND, 0.22, -21),
    "hit": ([("813420", 0.33, 0.42), ("816991", 0.35, 0.42), ("497968", 1.87, 0.3), ("497968", 4.11, 0.24)], SKIN, 0.2, -18),
    "take": ([("573200", 0.1, 0.34), ("573200", 0.74, 0.3), ("573200", 2.39, 0.32), ("573200", 4.51, 0.3)], PAPER, 0.16, -25),
    "stone": ([("813622", 0.04, 0.34), ("813622", 1.05, 0.34), ("813622", 2.21, 0.34), ("813622", 3.46, 0.34), ("521590", 0.1, 0.32), ("521590", 0.71, 0.32), ("521590", 1.27, 0.32), ("521590", 1.81, 0.32)], STONE, 0.2, -24),
    "earth": ([("750797", at, 0.34) for at in (1.87, 3.09, 4.31, 4.92, 5.61, 6.19, 10.84, 13.91)], EARTH, 0.18, -26),
}
# Cloth through the air: a swell, not a blow.
SWEEPS = {"cloth": ([("495390", 0.0, 0.6), ("495390", 1.4, 0.6), ("495390", 2.78, 0.55), ("495390", 5.04, 0.6)], AIR, -27),
          "whoosh": ([("391448", 6.76, 0.5), ("391448", 9.58, 0.5), ("391448", 2.1, 0.45), ("391448", 8.1, 0.45)], AIR, -23)}


def read(folder, number, cache={}):
    if number not in cache:
        cache[number] = forest.read(folder / f"{number}.mp3").mean(axis=1)
    return cache[number]


def piece(folder, number, start, length):
    """A stretch of a recording, silence where it has run out."""
    x = read(folder, number)[max(0, round(start * SR)):][:round(length * SR)]
    return np.concatenate([x, np.zeros(round(length * SR) - len(x))])


def coloured(x, curve):
    return shaped(np.concatenate([x, np.zeros(SR // 5)]), curve)[:len(x)]


def unit(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)


# ---- the child -------------------------------------------------------------
VOWELS = {"a": (900, 1500, 3000), "o": (560, 1000, 2900), "u": (420, 950, 2700), "e": (560, 2150, 3100), "i": (400, 2600, 3400)}


def syllable(sound, notes, seconds, breath=0.05, soft=0.02):
    """A small robot says a vowel, or slides from one to another: a voice along
    a line of notes, the mouth's resonances over it, and a flutter of circuits."""
    n = round(seconds * SR)
    u = np.linspace(0, 1, n)
    t = np.arange(n) / SR
    f0 = np.exp(np.interp(u, np.linspace(0, 1, len(notes)), np.log(notes))) * (1 + 0.012 * np.sin(2 * np.pi * 7 * t))
    spots = np.linspace(0, 1, len(sound))
    mouth = [np.interp(u, spots, [VOWELS[v][k] for v in sound]) for k in range(3)]
    phase = 2 * np.pi * np.cumsum(f0) / SR
    y = np.zeros(n)
    for k in range(1, 9):
        f = k * f0
        loud = sum(g / (1 + ((f - centre) / wide) ** 2) for centre, wide, g in zip(mouth, (170, 260, 380), (1, 0.55, 0.22)))
        y += (loud + 0.1 / k) * np.sin(phase * k + k * k * 0.4) * (f < 6500)
    y *= 1 + 0.2 * np.sin(2 * np.pi * 43 * t)
    y += breath * np.interp(np.arange(n), np.arange(n), noise(seconds)[:n]) * (u < 0.15)
    return y * swell(n, soft, min(0.09, seconds * 0.5))


def phrase(parts):
    """Syllables one after another: (sound, notes, seconds, wait)."""
    return np.concatenate([np.concatenate([syllable(s, n, d), np.zeros(round(w * SR))]) for s, n, d, w in parts])


def child():
    k = lambda *notes: [v * rng.uniform(0.97, 1.03) for v in notes]
    said = {
        "syllable": [phrase([(v, k(*n), d, 0)]) for v, n, d in (("a", (520, 600), 0.12), ("o", (610, 540), 0.13), ("e", (560, 590), 0.11), ("iu", (640, 560), 0.14), ("oa", (500, 590), 0.14), ("u", (540, 500), 0.12), ("ea", (620, 570), 0.13), ("i", (590, 650), 0.1), ("ao", (580, 500), 0.14), ("ue", (510, 610), 0.13))],
        "hello": [phrase([("o", k(500, 560), 0.13, 0.03), ("i", k(640, 780, 700), 0.27, 0)]), phrase([("e", k(540, 600), 0.12, 0.03), ("ei", k(600, 800, 760), 0.28, 0)])],
        "yes": [phrase([("i", k(560, 640), 0.11, 0.04), ("e", k(700, 860), 0.2, 0)]), phrase([("ao", k(580, 680), 0.13, 0.03), ("i", k(760, 880), 0.17, 0)])],
        "no": [phrase([("u", k(600, 560), 0.14, 0.05), ("o", k(500, 430), 0.24, 0)]), phrase([("ao", k(580, 540), 0.14, 0.05), ("u", k(480, 420), 0.24, 0)])],
        "cheer": [phrase([("i", k(600, 700), 0.1, 0.03), ("i", k(700, 800), 0.1, 0.03), ("ea", k(820, 1020, 900), 0.4, 0)]), phrase([("u", k(560, 640), 0.11, 0.02), ("ua", k(660, 980), 0.24, 0.03), ("i", k(960, 1050, 940), 0.25, 0)])],
        "aww": [phrase([("ao", k(680, 620, 430), 0.52, 0)]), phrase([("ou", k(640, 660, 410), 0.5, 0)])],
        "effort": [phrase([(v, k(*n), 0.13, 0)]) for v, n in (("a", (640, 820, 700)), ("o", (600, 760, 640)), ("e", (680, 860, 720)))],
    }
    colour = [(150, -40), (380, -2), (900, 0), (2600, 0), (4500, -8), (9000, -30)]
    return {f"kid{name.capitalize()}": [tamed(coloured(x, colour), -24) for x in takes] for name, takes in said.items()}


# ---- the door, the dark ----------------------------------------------------
def door(folder, opening):
    """Two heavy leaves of old wood: the bar runs, they groan round for two
    seconds and come to rest; or they swing to, and the bar falls back."""
    n = round(2.9 * SR)
    u = np.arange(n) / SR
    out = np.zeros(n)

    def add(number, start, length, at, loud, curve, speed=1.0, attack=0.004, release=0.2):
        m = round(length / speed * SR)
        x = piece(folder, number, start, length + 0.1)
        x = np.interp(np.arange(m) * speed, np.arange(len(x)), x)
        x = unit(coloured(x, curve)) * swell(m, attack, release)
        i = round(at * SR)
        out[i:i + m] += (loud * x)[:n - i]

    wood = [(60, -24), (130, -2), (300, 3), (900, 2), (2200, 0), (4500, -8), (9000, -24)]
    groan = [(150, -40), (330, -6), (600, 0), (1500, -3), (3000, -14), (6000, -34)]
    weight = [(60, -20), (130, 0), (350, 2), (800, -8), (2500, -30)]
    add("844329", 5.3, 1.7, 0.35, 0.3, weight, attack=0.3, release=0.5)
    if opening:
        add("513819", 9.0, 0.75, 0.0, 0.55, wood)
        add("235620", 3.72, 1.15, 0.42, 0.42, groan, 0.72, 0.12, 0.4)
        add("402465", 0.72, 0.45, 1.95, 0.7, wood)
    else:
        add("402465", 2.03, 0.8, 0.15, 0.3, groan, 0.6, 0.1, 0.4)
        add("402465", 3.05, 0.6, 1.9, 1.5, wood, release=0.35)
        add("513819", 14.8, 0.45, 2.3, 0.5, wood)
    return tamed(out * swell(n, 0.004, 0.3), -18)


def rising(n, low, high, back=False):
    """Air whose colour climbs (or falls), smoothly."""
    u = np.linspace(0, 1, n)
    u = 1 - u if back else u
    steps = np.geomspace(low, high, 7)
    layers = np.linspace(0, 1, 7)
    return sum(unit(coloured(noise(n / SR + 0.01)[:n], [(f / 4, -40), (f / 1.5, -6), (f, 0), (f * 1.6, -8), (f * 5, -44)])) * np.maximum(0, 1 - np.abs(u - c) * 6) ** 0.5 for f, c in zip(steps, layers))


def enter():
    """The dark takes it in: the air falls and closes."""
    n = round(3.2 * SR)
    t, u = np.arange(n) / SR, np.linspace(0, 1, n)
    hum = sum(g * np.sin(2 * np.pi * np.cumsum(f * (1 - 0.3 * u ** 0.7)) / SR + p) for f, g, p in ((196, 1, 0), (294, 0.5, 1), (395, 0.28, 2), (590, 0.1, 0)))
    x = rising(n, 180, 2000, back=True) * np.sin(np.pi * u ** 0.55) ** 1.3 + 0.55 * unit(hum) * np.sin(np.pi * u ** 0.8) ** 1.5 * (1 + 0.15 * np.sin(2 * np.pi * 3.1 * t))
    return tamed(x * swell(n, 0.15, 0.9), -21)


def arrive():
    """And opens on the other side: the air comes back, two soft notes in it."""
    n = round(3.4 * SR)
    t, u = np.arange(n) / SR, np.linspace(0, 1, n)
    x = rising(n, 300, 2600) * np.sin(np.pi * u ** 0.8) ** 1.6
    for at, f in ((0.9, 440), (1.25, 659.3)):
        s = np.maximum(0, t - at)
        x += 0.5 * (t > at) * np.minimum(1, s / 0.05) * np.exp(-s / 0.7) * (np.sin(2 * np.pi * f * s) + 0.25 * np.sin(2 * np.pi * 2.01 * f * s))
    return tamed(x * swell(n, 0.25, 0.9), -22)


def drip():
    hz = rng.uniform(900, 1700)
    x = np.zeros(round(0.45 * SR))
    for at, f, g in ((0, hz, 1), (rng.uniform(0.05, 0.09), hz * 1.35, 0.4)):
        b = bubble(f, 0.2, 0.012)[:len(x) - round(at * SR)]
        x[round(at * SR):][:len(b)] += g * b
    return tamed(x * swell(len(x), 0.001, 0.15), -26)


# ---- the beds --------------------------------------------------------------
def whole(n, hz):
    """The nearest pitch that fits the loop a whole number of times."""
    return round(hz * n / SR) * SR / n


def void():
    """The dark itself: a few notes that drift against each other, and air."""
    seconds = 12
    n = seconds * SR
    t = np.arange(n) / SR
    hum = sum(g * np.sin(2 * np.pi * whole(n, f) * t + p) * (0.35 + 0.65 * slow(n, 0.35)) for f, g, p in ((98, 0.8, 0), (147, 0.8, 1), (196, 1, 2), (197, 0.8, 0.4), (293.7, 0.6, 3), (295, 0.5, 1), (440, 0.16, 2)))
    air = wrapped(noise(seconds), [(60, -30), (150, -4), (320, 0), (700, -8), (2000, -26), (6000, -50)])
    return tamed(0.8 * unit(hum) + 0.55 * unit(air) * (0.5 + 0.8 * slow(n, 0.3)), -26)


def shrine():
    """Still air between stones."""
    seconds = 12
    n = seconds * SR
    low = wrapped(noise(seconds), [(60, -30), (140, -4), (260, 0), (520, -3), (1200, -16), (4000, -40)])
    ring = wrapped(noise(seconds), [(200, -50), (290, -20), (311, 0), (335, -20), (440, -24), (466, -4), (495, -24), (900, -50)])
    return tamed(unit(low) * (0.7 + 0.5 * slow(n, 0.3)) + 0.35 * unit(ring) * (0.3 + 0.9 * slow(n, 0.4)), -31)


def candles(folder):
    """A few wicks: what snaps in the recording, without its hiss."""
    x = seamless(read(folder, "680476")[round(4 * SR):], 18)
    x = wrapped(x, [(80, -40), (250, -8), (700, 0), (3500, 2), (7000, -4), (12000, -20)])
    power = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, "same"))
    floor = np.percentile(power, 50)
    x *= np.clip((power / floor - 1) / 1.5, 0.12, 1)
    flame = wrapped(noise(18), [(60, -30), (160, -2), (380, 0), (900, -12), (4000, -40)]) * (0.2 + slow(len(x), 4) ** 3)
    return tamed(unit(x) + 0.3 * unit(flame), -24)


def city(folder):
    """A town below, far off: its murmur, without what is near the recorder."""
    x = even(seamless(read(folder, "868876")[round(62 * SR):], 26, 3), 1.5, 0.4)
    return tamed(wrapped(x, [(50, -30), (120, -8), (230, 0), (600, 1), (1100, -5), (2200, -18), (5000, -44)]), -26)


def main():
    folder = Path(sys.argv[1])
    forest.OUT.mkdir(parents=True, exist_ok=True)
    forest.rng = np.random.default_rng(1988)
    info = {}
    for name, x, rate in (("candles", candles(folder), "56k"), ("shrine", shrine(), "40k"), ("void", void(), "40k"), ("city", city(folder), "48k")):
        forest.loop(name, x, rate, info)
    takes = {}
    for name, (cuts, colour, release, loud) in CUTS.items():
        for number, at, length in cuts:
            x = piece(folder, number, at - 0.02, length)
            takes.setdefault(name, []).append(tamed(coloured(x, colour) * swell(len(x), 0.004, release), loud))
    for name, (cuts, colour, loud) in SWEEPS.items():
        for number, at, length in cuts:
            x = piece(folder, number, at, length)
            takes.setdefault(name, []).append(tamed(coloured(x, colour) * swell(len(x), length * 0.25, length * 0.4), loud))
    takes.update(child(), doorOpen=[door(folder, 1)], doorShut=[door(folder, 0)], enter=[enter()], arrive=[arrive()], drip=[drip() for _ in range(5)])
    gap = np.zeros(round(GAP * SR))
    track, table, at = [gap], {}, len(gap)
    for name, sounds in takes.items():
        for x in sounds:
            table.setdefault(name, []).append([round(at / SR, 4), round(len(x) / SR, 4)])
            track += [x, gap]
            at += len(x) + len(gap)
    forest.write("bits.mp3", np.concatenate(track), "64k")
    rows = ",\n".join(f" {name}:{json.dumps(spots, separators=(',', ':'))}" for name, spots in table.items())
    loops = ",".join(f"{name}:{seconds}" for name, seconds in info.items())
    (ROOT / "static/js/thing-sound-map.js").write_text(f"// Written by tools/audio/build_thing_sounds.py: how long each loop runs and\n// where each short sound is in bits.mp3 ([start, length] in seconds).\nexport const EDGE={forest.EDGE},LOOPS={{{loops}}};\nexport const BITS={{\n{rows},\n}};\n", newline="\n")


if __name__ == "__main__":
    main()
