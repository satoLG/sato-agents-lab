"""The forest's sounds (static/audio/forest). The beds come from five public
domain recordings (origins and licences in static/audio/forest/README.md), cut
into loops with no seam; everything short (steps, splashes, birds, frogs) is
drawn here, sample by sample.

    python tools/audio/build_forest_sounds.py FOLDER_WITH_THE_RECORDINGS

Needs numpy and ffmpeg. The same seed gives the same sounds."""
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parents[2] / "static/audio/forest"
rng = np.random.default_rng(2026)


# ---- signals ---------------------------------------------------------------
def read(path, start=0.0, length=None):
    cut = ["-ss", str(start)] + (["-t", str(length)] if length else [])
    raw = subprocess.run(["ffmpeg", "-v", "error", *cut, "-i", str(path), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def write(name, x, rate):
    channels = x.shape[1] if x.ndim > 1 else 1
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(channels), "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", rate, str(OUT / name)], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)


def shaped(x, curve):
    """Filter by a gain per frequency, given as points (Hz, dB)."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    hz, db = zip(*curve)
    gain = 10 ** (np.interp(np.log10(np.maximum(f, 1)), np.log10(hz), db) / 20)
    return np.fft.irfft((np.fft.rfft(x, axis=0).T * gain).T, n, axis=0)


def band(x, low, high, slope=24):
    return shaped(x, [(low / 4, -2 * slope), (low, 0), (high, 0), (min(high * 4, 22000), -2 * slope)])


def slow(n, hz, low=0.0, high=1.0):
    """A smooth random line that repeats after n samples."""
    k = max(2, round(n / SR * hz))
    points = rng.uniform(low, high, k)
    t = np.arange(n) / n * k
    i, u = t.astype(int) % k, t % 1
    u = u * u * (3 - 2 * u)
    return points[i] * (1 - u) + points[(i + 1) % k] * u


def noise(seconds):
    return rng.standard_normal(round(seconds * SR))


def level(x, rms):
    return x * (10 ** (rms / 20) / math.sqrt(np.mean(np.square(x))))


def circular(x, seconds, fade=2.5):
    """A loop without a seam: the end melts into what comes before the start."""
    n, f = round(seconds * SR), round(fade * SR)
    assert len(x) >= n + f, "the recording is too short"
    t = np.linspace(0, math.pi / 2, f)
    if x.ndim > 1:
        t = t[:, None]
    y = x[f:n + f].copy()
    y[-f:] = y[-f:] * np.cos(t) + x[:f] * np.sin(t)
    return y


EDGE = 0.25  # an encoder smears the ends, so a loop carries a little of itself on both sides


def loop(name, x, rate, info):
    e = round(EDGE * SR)
    write(name + ".mp3", np.concatenate([x[-e:], x, x[:e]]), rate)
    info[name] = round(len(x) / SR, 4)


def place(track, at, x, gain=1.0):
    """Add a short sound to a track that repeats."""
    i = (round(at * SR) + np.arange(len(x))) % len(track)
    np.add.at(track, i, x * gain if track.ndim == 1 else (x * gain)[:, None] * np.ones(track.shape[1]))


def tone(freqs, gains=(1.0,), rough=0.0):
    """A voice along a line of frequencies, with harmonics."""
    phase = 2 * math.pi * np.cumsum(freqs) / SR
    y = sum(g * np.sin(phase * (k + 1)) for k, g in enumerate(gains))
    return y * (1 + rough * np.sin(2 * math.pi * 95 * np.arange(len(freqs)) / SR))


def swell(n, attack, release):
    a, r = max(1, round(attack * SR)), max(1, round(release * SR))
    e = np.ones(n)
    a, r = min(a, n), min(r, n)
    e[:a] *= np.sin(np.linspace(0, math.pi / 2, a)) ** 2
    e[n - r:] *= np.cos(np.linspace(0, math.pi / 2, r)) ** 2
    return e


# ---- water -----------------------------------------------------------------
def bubble(hz, rise=0.12, long=0.0):
    """One bubble rings at the pitch of its size, a little higher as it nears
    the surface, and dies the quicker the smaller it is."""
    decay = 13.0 / hz * 7 + long
    t = np.arange(round(decay * 7 * SR)) / SR
    return np.sin(2 * math.pi * hz * (t + rise * t * t / decay / 2)) * np.exp(-t / decay) * np.minimum(1, t / 0.0012)


def gurgle(seconds, rate, low, high):
    track = np.zeros(round(seconds * SR))
    for _ in range(round(seconds * rate)):
        hz = low * (high / low) ** (rng.random() ** 0.8)
        place(track, rng.random() * seconds, bubble(hz, rng.uniform(0.05, 0.35)), (low / hz) ** 0.7 * rng.random() ** 2)
    return track


def creek(stream):
    x = circular(stream.mean(1), 22)
    x = level(shaped(x, [(60, -40), (180, -8), (500, 0), (2500, 1), (6000, -3), (14000, -16)]), -27)
    talk = gurgle(22, 55, 420, 2300) * (0.35 + 0.9 * slow(len(x), 0.7) ** 1.5)
    return x * (0.75 + 0.5 * slow(len(x), 0.35)) + level(talk, -34)


def falls(stream):
    """The same water, slower and lower, piled up: weight below, hiss above."""
    n = 14 * SR
    sides = []
    for side in range(2):
        layers = np.zeros(n)
        for k, (speed, gain) in enumerate(((0.42, 1.0), (0.6, 0.8), (1.0, 0.55))):
            source = stream[round((side * 31 + k * 17) * SR):, side]
            m = round((14 + 3) * SR)
            layers += gain * level(circular(np.interp(np.arange(m) * speed, np.arange(len(source)), source), 14), -24)
        body = shaped(circular(noise(17), 14), [(25, -30), (60, 0), (160, -2), (500, -11), (2000, -20), (9000, -30)])
        surge = 0.72 + 0.56 * slow(n, 1.3)
        sides.append(level(layers, -24) * (0.85 + 0.3 * slow(n, 2.2)) + level(body, -24) * surge)
    x = np.stack(sides, 1)
    x = shaped(x, [(30, -18), (70, 0), (400, 1), (1500, 0), (5000, -3), (12000, -9)])
    drops = gurgle(14, 70, 700, 3200)
    return level(x, -22) + level(drops, -40)[:, None]


# ---- fire and air ----------------------------------------------------------
def snap(size):
    """Wood giving way: a click, its ring and a puff of sparks."""
    n = round((0.03 + 0.09 * size) * SR)
    t = np.arange(n) / SR
    click = noise(n / SR)[:n] * np.exp(-t / (0.0012 + 0.003 * size))
    ring = np.sin(2 * math.pi * rng.uniform(700, 2600) * (1.3 - 0.7 * size) * t) * np.exp(-t / (0.004 + 0.01 * size))
    return band(np.pad(click + 0.7 * ring, (0, 400)), 350, 9000) * size


def fire(recording):
    x = circular(recording[round(0.4 * SR):].mean(1), 20, 3)
    x = level(shaped(x, [(40, -20), (120, 0), (6000, 0), (9000, -8), (14000, -24)]), -30)
    n = len(x)
    flames = shaped(circular(noise(23), 20, 3), [(30, -25), (70, 0), (220, 0), (600, -14), (3000, -34)])
    x = x + level(flames * (0.3 + slow(n, 3.5) ** 2), -30)
    crackle = np.zeros(n)
    at = 0.0
    while at < 20:
        at += rng.exponential(0.11)
        place(crackle, at, snap(0.08 + 0.3 * rng.random() ** 3))
        if rng.random() < 0.07:  # a run of them
            for _ in range(rng.integers(3, 8)):
                place(crackle, at + rng.exponential(0.07), snap(0.12 + 0.75 * rng.random() ** 2))
    return x + crackle * 0.3


def leaves(wind):
    """Wind in the crown: the recorded gusts carry the hiss of the leaves."""
    x = circular(wind, 12, 2.5)
    n = len(x)
    gust = np.sqrt(np.maximum(0, np.fft.irfft(np.fft.rfft(np.square(x.mean(1))) * (np.fft.rfftfreq(n, 1 / SR) < 1.2), n)))
    gust = gust / gust.max()
    out = np.zeros((n, 2))
    for side in range(2):
        hiss = shaped(circular(noise(14.5), 12), [(200, -34), (900, -12), (2200, 0), (5200, 0), (9000, -7), (15000, -20)])
        flutter = 0.6 + 0.8 * slow(n, 11)
        out[:, side] = hiss * (0.12 + gust ** 1.6) * flutter
    return level(out, -28) + level(shaped(x, [(50, -20), (160, 0), (700, -4), (2500, -18), (8000, -40)]), -31)


def day(birds):
    """The morning in the woods, with the hum of insects under it."""
    x = circular(birds[round(48 * SR):], 28, 4)
    x = shaped(x, [(80, -50), (400, -26), (1100, -3), (1800, 0), (7000, 0), (12000, -8)])
    n = len(x)
    out = level(x, -31)
    for side in range(2):
        t = np.arange(n) / SR
        rate = round(137 * 28) / 28
        wings = band(circular(noise(32), 28, 4), 4300 + side * 350, 6100 + side * 350) * (0.5 + 0.5 * np.sin(2 * math.pi * rate * t + side))
        out[:, side] += level(wings * (0.1 + slow(n, 0.14) ** 2), -43)
    return out


def night(crickets):
    x = circular(crickets[round(1.0 * SR):], 26, 4)
    return level(shaped(x, [(80, -40), (250, -14), (900, -8), (2500, 0), (6000, -1), (11000, -12)]), -30)


# ---- the robot's touch -----------------------------------------------------
def brush(seconds, grains, low, high, body, crisp=1.0):
    """Blades and leaves sliding by: a breath of noise and many small ticks."""
    n = round(seconds * SR)
    peak = rng.uniform(0.3, 0.5)
    t = np.linspace(0, 1, n)
    curve = np.where(t < peak, (t / peak) ** 1.4, np.maximum(0, (1 - t) / (1 - peak)) ** 1.7)
    x = band(noise(seconds)[:n], low, high) * curve * body
    ticks = np.zeros(n + 2000)
    for _ in range(grains):
        at = rng.beta(2.2, 2.8) * (seconds - 0.03)
        k = round(rng.uniform(0.002, 0.012) * SR)
        g = rng.standard_normal(k) * np.exp(-np.arange(k) / k * 4) * rng.random() ** 2
        i = round(at * SR)
        ticks[i:i + k] += g
    ticks = band(ticks, low * 1.2, min(high * 1.4, 15000))[:n]
    return x / np.abs(x).max() * 0.55 + ticks / np.abs(ticks).max() * 0.6 * crisp


def grass():
    return brush(rng.uniform(0.34, 0.46), 60, 1800, 7000, 1, 0.55)


def litter():
    """Dry leaves on the earth: fewer, larger, crisper."""
    return brush(rng.uniform(0.3, 0.42), 34, 900, 6500, 1, 1.25)


def foliage():
    """A shrub pushed aside, its big leaves flapping back."""
    x = brush(rng.uniform(0.6, 0.85), 90, 700, 6000, 1, 0.9)
    for _ in range(5):
        k = round(rng.uniform(0.03, 0.07) * SR)
        i = rng.integers(round(0.15 * SR), len(x) - k)
        x[i:i + k] += band(rng.standard_normal(k), 250, 1600) * np.exp(-np.arange(k) / k * 5) * 0.4 * rng.random()
    return x


def gravel():
    x = np.zeros(round(0.42 * SR))
    for _ in range(26):
        at, k = rng.beta(2, 3) * 0.33, round(0.045 * SR)
        t = np.arange(k) / SR
        hz = rng.uniform(1400, 4800)
        knock = (np.sin(2 * math.pi * hz * t) + 0.6 * np.sin(2 * math.pi * hz * 1.73 * t)) * np.exp(-t / rng.uniform(0.002, 0.007))
        i = round(at * SR)
        x[i:i + k] += knock * rng.random() ** 2
    return x + band(noise(0.42)[:len(x)], 500, 3500) * swell(len(x), 0.1, 0.25) * 0.1


def glide():
    """Hovering low over water: it parts, laps and closes behind."""
    seconds = rng.uniform(0.75, 0.95)
    n = round(seconds * SR)
    x = band(noise(seconds)[:n], 350, 2600) * swell(n, 0.25, 0.5) * 0.25
    for _ in range(16):
        b = bubble(rng.uniform(320, 1300), rng.uniform(0.1, 0.4))
        i = round(rng.beta(2, 2.6) * (seconds - 0.1) * SR)
        b = b[:n - i]
        x[i:i + len(b)] += b * rng.random() ** 1.5 * 0.6
    return x * swell(n, 0.02, 0.15)


def plip():
    n = round(0.5 * SR)
    x = np.zeros(n)
    for at, hz, g in ((0, rng.uniform(420, 620), 1), (rng.uniform(0.07, 0.12), rng.uniform(800, 1200), 0.45)):
        b = bubble(hz, 0.5)[:n - round(at * SR)]
        x[round(at * SR):round(at * SR) + len(b)] += b * g
    return x


def splash(big):
    seconds = 1.5 if big else 0.8
    n = round(seconds * SR)
    t = np.arange(n) / SR
    burst = band(noise(seconds)[:n], 300 if big else 600, 7500) * np.minimum(1, t / 0.012) * np.exp(-t / (0.32 if big else 0.13))
    thump = np.sin(2 * math.pi * (150 - 90 * np.minimum(1, t / 0.1)) * t) * np.exp(-t / 0.07) * (0.9 if big else 0.35)
    x = burst / np.abs(burst).max() * 0.8 + thump
    for _ in range(46 if big else 20):
        b = bubble(rng.uniform(450, 2800), rng.uniform(0.1, 0.4))
        i = round((0.03 + rng.exponential(0.3 if big else 0.16)) * SR)
        if i < n - 100:
            b = b[:n - i]
            x[i:i + len(b)] += b * 0.4 * rng.random() ** 1.5
    return x * swell(n, 0.001, 0.3)


def cloth():
    n = round(0.5 * SR)
    return band(noise(0.5)[:n], 260, 1900) * swell(n, 0.16, 0.3) * (0.4 + slow(n, 14))


def drip():
    """A drop in a still puddle: the tick of it and the bubble it leaves."""
    x = np.pad(bubble(rng.uniform(900, 2100), 0.9, 0.012), (round(0.012 * SR), 600))
    k = round(0.006 * SR)
    x[:k] += band(rng.standard_normal(k), 2000, 9000) * np.linspace(1, 0, k) * 0.35
    return x


# ---- voices of the wood ----------------------------------------------------
def notes(score, gains=(1, 0.12, 0.03), rough=0.0):
    """Whistles: (from Hz, to Hz, seconds, pause after, loudness, vibrato)."""
    parts = []
    for a, b, seconds, pause, loud, vibrato in score:
        n = round(seconds * SR)
        t = np.linspace(0, 1, n)
        line = a * (b / a) ** (t * t * (3 - 2 * t)) * (1 + vibrato * np.sin(2 * math.pi * 26 * np.arange(n) / SR))
        parts += [tone(line, gains, rough) * swell(n, min(0.03, seconds / 3), min(0.07, seconds / 2)) * loud, np.zeros(round(pause * SR))]
    return np.concatenate(parts)


def thrush():
    """Sabiá: round, unhurried whistles, each turn a little different."""
    steps = [1480, 1660, 1860, 2090, 2350, 2640]
    score = []
    k = rng.integers(0, len(steps))
    for _ in range(rng.integers(6, 9)):
        k = (k + rng.integers(1, len(steps))) % len(steps)
        a, b = steps[k], steps[min(len(steps) - 1, max(0, k + rng.integers(-1, 2)))]
        score.append((a, b * rng.uniform(0.97, 1.03), rng.uniform(0.13, 0.3), rng.uniform(0.05, 0.16), rng.uniform(0.6, 1), rng.choice([0, 0, 0.02, 0.035])))
    return notes(score)


def kiskadee():
    """Bem-te-vi: two short calls and a long, bright one."""
    k = rng.uniform(0.96, 1.04)
    return notes([(2300 * k, 2750 * k, 0.12, 0.05, 0.75, 0), (2050 * k, 2350 * k, 0.09, 0.05, 0.6, 0), (3650 * k, 2350 * k, 0.36, 0.05, 1, 0.012)], (1, 0.42, 0.2, 0.08), 0.28)


def bellbird():
    """Araponga: a hammer on an anvil, far away."""
    n = round(0.7 * SR)
    t = np.arange(n) / SR
    hit = sum(g * np.sin(2 * math.pi * f * t) * np.exp(-t / d) for f, g, d in ((2950, 1, 0.11), (3020, 0.5, 0.16), (5900, 0.25, 0.04), (1480, 0.25, 0.05)))
    return np.concatenate([hit * np.minimum(1, t / 0.002) * loud for loud in (0.9, 1, 0.8)])


def tanager():
    """Saíras passing: thin, quick, high."""
    return notes([(rng.uniform(6200, 7400), rng.uniform(5200, 6400), rng.uniform(0.04, 0.07), rng.uniform(0.05, 0.11), rng.uniform(0.4, 1), 0) for _ in range(rng.integers(5, 9))], (1, 0.05))


def potoo():
    """Urutau: a slow whistle that falls, step by step."""
    hz, score = 1180 * rng.uniform(0.96, 1.04), []
    for i in range(5):
        score.append((hz * 1.04, hz * 0.93, 0.62 - i * 0.05, 0.13, 1 - i * 0.13, 0.004))
        hz *= 0.86
    return notes(score, (1, 0.08))


def owl():
    """Corujinha: a soft purr that grows and drops."""
    n = round(1.7 * SR)
    t = np.arange(n) / SR
    line = np.interp(t, [0, 0.8, 1.7], [620, 720, 640])
    return tone(line, (1, 0.18, 0.05)) * (0.5 + 0.5 * np.sin(2 * math.pi * 13.5 * t)) ** 1.6 * swell(n, 0.7, 0.35)


def hammer_frog():
    """Sapo-martelo: metal knocks by the water."""
    n = round(0.42 * SR)
    t = np.arange(n) / SR
    hz = rng.uniform(1050, 1250)
    knock = (np.sin(2 * math.pi * hz * t) + 0.35 * np.sin(2 * math.pi * hz * 2.02 * t)) * np.exp(-t / 0.035) * np.minimum(1, t / 0.0015)
    return np.concatenate([knock * rng.uniform(0.7, 1) for _ in range(rng.integers(3, 6))])


def tree_frog():
    n = round(0.055 * SR)
    t = np.arange(n) / SR
    one = np.sin(2 * math.pi * (2700 + 500 * t / t[-1]) * t) * swell(n, 0.004, 0.04)
    return np.concatenate([np.pad(one * rng.uniform(0.6, 1), (0, round(0.075 * SR))) for _ in range(rng.integers(3, 7))])


def creak():
    """A bough leaning in the wind."""
    x = np.zeros(round(1.3 * SR))
    at = 0.05
    while at < 1.15:
        t = np.arange(round(0.05 * SR)) / SR
        tick = np.sin(2 * math.pi * 310 * t) * np.exp(-t / 0.006) + 0.6 * np.sin(2 * math.pi * 720 * t) * np.exp(-t / 0.004)
        i = round(at * SR)
        tick = tick[:len(x) - i]
        x[i:i + len(tick)] += tick * math.sin(math.pi * at / 1.3) * rng.uniform(0.5, 1)
        at += 0.016 + 0.03 * abs(math.sin(at * 4.2)) + rng.random() * 0.006
    return x


# name: (how, how many, loudness of the loudest 50 ms, dB)
BITS = {
    "grass": (grass, 6, -20), "litter": (litter, 6, -20), "foliage": (foliage, 5, -18), "gravel": (gravel, 5, -21),
    "glide": (glide, 5, -20), "plip": (plip, 4, -20), "splash": (lambda: splash(False), 3, -16), "plunge": (lambda: splash(True), 2, -13),
    "cloth": (cloth, 3, -22), "drip": (drip, 5, -18), "creak": (creak, 2, -22),
    "thrush": (thrush, 4, -16), "kiskadee": (kiskadee, 2, -16), "bellbird": (bellbird, 1, -16), "tanager": (tanager, 3, -18),
    "potoo": (potoo, 2, -16), "owl": (owl, 1, -18), "hammer": (hammer_frog, 3, -16), "treefrog": (tree_frog, 3, -18),
}


def loudest(x):
    k = round(0.05 * SR)
    power = np.convolve(np.square(x), np.ones(k) / k, "valid") if len(x) > k else np.array([np.mean(np.square(x))])
    return 10 * math.log10(power.max())


def bits(info):
    """Every short sound in one file, a gap between them; `info` says where."""
    gap = np.zeros(round(0.15 * SR))
    track, table = [gap], {}
    at = len(gap)
    for name, (make, count, loud) in BITS.items():
        for _ in range(count):
            x = make()
            x = x * 10 ** ((loud - loudest(x)) / 20)
            x = x * min(1, 0.89 / np.abs(x).max())
            table.setdefault(name, []).append([round(at / SR, 4), round(len(x) / SR, 4)])
            track += [x, gap]
            at += len(x) + len(gap)
    write("bits.mp3", np.concatenate(track), "80k")
    info["bits"] = table


def main():
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    stream = read(folder / "stream.ogg")
    info = {}
    loop("creek", creek(stream[: 40 * SR]), "72k", info)
    loop("falls", falls(stream), "112k", info)
    loop("fire", fire(read(folder / "fireplace.ogg")), "72k", info)
    loop("leaves", leaves(read(folder / "wind.ogg")), "88k", info)
    loop("day", day(read(folder / "birds.ogg")), "88k", info)
    loop("night", night(read(folder / "summer-night.ogg")), "80k", info)
    bits(info)
    table = info.pop("bits")
    rows = ",\n".join(f" {name}:{json.dumps(spots, separators=(',', ':'))}" for name, spots in table.items())
    loops = ",".join(f"{name}:{seconds}" for name, seconds in info.items())
    target = Path(__file__).resolve().parents[2] / "static/js/forest-sound-map.js"
    target.write_text(f"// Written by tools/audio/build_forest_sounds.py: how long each loop runs, what\n// its file carries of itself before the start, and where each short sound is in\n// bits.mp3 ([start, length] in seconds).\nexport const EDGE={EDGE};\nexport const LOOPS={{{loops}}};\nexport const BITS={{\n{rows},\n}};\n")


if __name__ == "__main__":
    main()
