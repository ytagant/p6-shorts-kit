#!/usr/bin/env python3
"""Music + SFX stems for "The Day a Wave of Molasses Hit Boston" (all original synthesis).
usage: python3 audio.py <voice> <outdir>   -> outdir/music.wav, outdir/sfx.wav (48 kHz stereo, exact voice length)
Music: a 112 BPM jaunty Boston street groove in G (plucked guitar groove, fife lead, brush + triangle)
for the hook and the giant tank; it thins sneaky for the leaks and the paint job; a warm pad for the
quiet January afternoon; a sudden low brass boom for the burst; a driving timpani + snare groove for
the wave; tense brass pulses for the fire station and the train; a sad pad for the twenty-one lost;
smug music box for the settlement; warm pad + music box for the North End, with a comic sting on
"still smell molasses" (f1488).
SFX: breeze + birds beds, tin-can drips, a paint brush, the tank burst (whoosh + metal clang + splash),
the wave's pounding rumble, running boots, a fire-station crash, a trestle groan, coin clinks for the
settlement, and one soft final bell in the tail.
Event times in frames / 30."""
import sys, subprocess
import numpy as np
from dsp import SR, ns, tt, rng, lp, hp, bp, colored, smooth_noise, fades, phase, modal, pan, st, place, widen, make_ir, convolve_st, write_wav
from instruments import m2f, pluck, pad, fife, glock, musicbox, timpani, cymbal, brush, triangle, brass, snare, snare_roll
from sfx_gen import rattle, clink, whoosh, bird_chirps, crickets, breeze, boot, creak, flag_flutter, babble, hurrah, column_stomp, bubbles

FPS = 30.0
F = lambda f: f / FPS


def voice_len(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return len(raw) // 4


# ================================================================ extra synths
def bell(r, f0=196.0, a=1.0):
    """A church bell: inharmonic partials, the hum a octave under the prime, long decays."""
    d = 4.2
    modes = [(f0 * 0.5, 1.0, 1.5), (f0 * 1.0, 0.85, 1.15), (f0 * 1.19, 0.45, 0.6), (f0 * 1.5, 0.3, 0.45), (f0 * 2.0, 0.5, 0.8), (f0 * 2.74, 0.16, 0.3)]
    y = modal(d, modes, r)
    t = tt(d)
    y += hp(r.standard_normal(len(t)), 3000) * np.exp(-t / 0.002) * 0.35   # the striker's tick
    return fades(y * a, 0.0, 0.4)


def wood_thock(r, a=1.0):
    """A wooden bucket knocked / set down: hollow timber modes + a tap."""
    d = 0.5
    t = tt(d)
    y = modal(d, [(150, 1.0, 0.09), (290, 0.7, 0.06), (470, 0.4, 0.04), (760, 0.2, 0.025)], r)
    y += bp(r.standard_normal(len(t)), 500, 3000, 1) * np.exp(-t / 0.006) * 0.8
    return fades(y * a, 0.0, 0.06)


def plop(r, a=1.0):
    """A molasses drip into a tin can: a falling sine blip + a few bubbles."""
    d = 0.45
    t = tt(d)
    f = 300 * np.exp(-t / 0.05) + 85
    y = np.sin(phase(f)) * np.exp(-t / 0.07)
    b = bubbles(0.25, r, 26)
    y[ns(0.05):ns(0.05) + len(b)] += b * 0.35
    return fades(y * a, 0.0, 0.05)


def step_soft(r, a=0.5):
    """A careful tiptoe on dirt: low thud + a whisper of grit."""
    d = 0.22
    t = tt(d)
    y = lp(r.standard_normal(len(t)), 300, 2) * np.exp(-t / 0.03) * 1.2
    y += np.sin(phase(75 * np.ones(len(t)))) * np.exp(-t / 0.05) * 0.6
    y += bp(r.standard_normal(len(t)), 900, 3500, 1) * np.exp(-t / 0.012) * 0.18
    return fades(y * a, 0.0, 0.04)


def clang(r, a=1.0):
    """A distant sword-on-steel clang, low-passed by distance (the clash stays tasteful)."""
    d = 0.7
    t = tt(d)
    y = modal(d, [(2100, 0.7, 0.05), (3400, 0.5, 0.035), (4900, 0.3, 0.02)], r)
    y += hp(r.standard_normal(len(t)), 2500) * np.exp(-t / 0.004) * 0.5
    return lp(fades(y * a, 0.0, 0.08), 3600, 2)


def rumble(dur, r, a=1.0):
    """The wave's low pounding: brown noise, low-passed, with a slow swell and fall."""
    n = ns(dur)
    t = np.linspace(0, 1, n)
    env = np.sin(np.pi * np.clip(t, 0, 1)) ** 1.5
    y = lp(colored(n, r, -2.0), 160, 2) * env
    y += lp(colored(n, r, -1.0), 420, 2) * env * 0.4
    return fades(y * a, 0.02, 0.08)


# ================================================================ music
def music(N):
    """Jaunty Boston street groove in G, 112 BPM. Structure follows the story beats (frames in the docstring)."""
    r = rng(11)
    out = np.zeros((2, N))
    beat = 60 / 112.0
    e8 = beat / 2
    bar = 4 * beat
    END = N / SR
    roots = [43, 43, 47, 43, 45, 43, 40, 43]  # G G B G A G E G

    def groove(t0, t1, intensity=1.0):
        """plucked guitar groove: root on 1, fifth on 3, chord plucks on the offbeats, brush on 2 + 4"""
        t, i = t0, 0
        while t < t1 - 0.01:
            root = roots[(i // 8) % 8]
            ph = i % 8
            if ph == 0:
                place(out, pan(pluck(m2f(root), 0.85, r, dur=1.1, bright=0.4, pos=0.2), -0.05), t, 0.85 * intensity)
            elif ph == 4:
                place(out, pan(pluck(m2f(root + 7), 0.7, r, dur=0.9, bright=0.4, pos=0.2), -0.05), t, 0.7 * intensity)
            elif ph in (2, 6):
                place(out, pan(brush(0.4 * intensity, r), 0.15), t, 0.5)
            else:
                place(out, pan(pluck(m2f(root + 12 + (7 if ph == 5 else 4)), 0.4, r, dur=0.4, bright=0.5, pos=0.2), 0.12), t, 0.5 * intensity)
            if i % 16 == 0:
                place(out, pan(triangle(0.25 * intensity, r, 1.4), 0.3), t, 0.5)
            t += e8
            i += 1

    def lead(t0, notes, vel=0.5, p=0.12):
        for (b, d, m) in notes:
            ts = t0 + b * beat
            dur = d * beat * 0.95
            if dur <= 0.04 or ts >= END - 0.1:
                continue
            place(out, pan(fife(m2f(m), dur, vel, r, rel=0.06), p), ts, 1.0)

    # G-major fife phrases (jaunty, a little cheeky)
    A = [(0, 1, 67), (1, 0.5, 71), (1.5, 0.5, 67), (2, 1.5, 62), (3.5, 0.5, 67), (4, 1, 71), (5, 1, 74), (6, 2, 71)]
    B = [(0, 0.5, 74), (0.5, 0.5, 71), (1, 1, 67), (2, 1, 62), (3, 1, 67), (4, 0.5, 69), (4.5, 0.5, 71), (5, 1, 74), (6, 2, 71)]
    # --- the hook + the tank (0 -> f428): full jaunty groove
    groove(0.0, F(428), 1.0)
    lead(bar, A)
    lead(3 * bar, B)
    lead(5 * bar, A, 0.46)
    lead(7 * bar, B, 0.4)
    # --- the leak + the paint (f428 -> f662): sneaky and sparse — a descending pluck line
    t, i = F(430), 0
    sneak = [67, 66, 64, 62, 64, 66, 67, 71]
    while t < F(658):
        place(out, pan(pluck(m2f(sneak[i % 8]), 0.4, r, dur=0.5, bright=0.5, pos=0.15), 0.1 if i % 2 else -0.1), t, 0.55)
        if i % 4 == 0:
            place(out, pan(brush(0.25, r), 0.1), t, 0.4)
        t += beat
        i += 1
    # --- the calm afternoon (f662 -> f755): a warm pad, one slow pluck
    place(out, pad([m2f(43), m2f(47), m2f(50)], F(753) - F(664), 0.2, r, att=0.9, rel=1.0, warm=900), F(664), 1.0)
    t = F(670)
    while t < F(748):
        place(out, pan(pluck(m2f(59), 0.32, r, dur=2.0, bright=0.25, pos=0.1), -0.1), t, 0.45)
        t += bar * 2
    # --- the burst (f755 -> f793): everything stops — one low brass boom + timpani
    place(out, pan(brass(m2f(43), 1.2, 0.6, r, kind="tuba", rel=0.3), 0.0), F(766), 0.9)
    place(out, pan(timpani(m2f(31), 0.9, r, 1.6), 0.0), F(766), 0.9)
    # --- the wave (f793 -> f996): driving groove — timpani pound, snare, fast pluck runs
    t = F(793)
    i = 0
    while t < F(994):
        root = roots[(i // 4) % 8]
        place(out, pan(timpani(m2f(root - 12 if root > 40 else root), 0.55, r, 1.1), 0.0), t, 0.85)
        if i % 2 == 1:
            place(out, pan(snare(0.4, r), 0.1), t, 0.5)
        t += beat
        i += 1
    t, i = F(797), 0
    run_notes = [67, 71, 74, 79, 74, 71, 69, 67]
    while t < F(988):
        place(out, pan(pluck(m2f(run_notes[i % 8]), 0.36, r, dur=0.3, bright=0.55, pos=0.2), 0.1 if i % 2 else -0.1), t, 0.65)
        t += e8
        i += 1
    # --- the fire station + the train (f996 -> f1189): tense brass pulses + a snare roll
    place(out, pan(brass(m2f(55), 1.1, 0.55, r, kind="tuba", rel=0.25), 0.0), F(1000), 0.9)
    for (ts, v) in snare_roll(F(1020), F(1080), 0.1, 0.5, r):
        place(out, pan(snare(v, r), 0.05), ts, 0.7)
    t = F(1000)
    i = 0
    while t < F(1186):
        place(out, pan(brass(m2f(43), beat * 1.6, 0.4, r, kind="tuba", rel=0.1), -0.05), t, 0.7)
        t += beat
        i += 1
    # --- the toll (f1189 -> f1283): a sad G-minor pad, one pluck every 2 bars
    place(out, pad([m2f(43), m2f(46), m2f(50)], F(1281) - F(1191), 0.2, r, att=0.9, rel=1.0, warm=600), F(1191), 1.0)
    t = F(1198)
    while t < F(1276):
        place(out, pan(pluck(m2f(50), 0.32, r, dur=2.2, bright=0.22, pos=0.1), -0.1), t, 0.45)
        t += bar * 2
    # --- the settlement (f1283 -> f1388): smug music box over a lazy pluck
    t = F(1285)
    i = 0
    smug = [67, 71, 74, 71, 67, 65, 67, 71]
    while t < F(1384):
        place(out, pan(musicbox(m2f(smug[i % 8] + 12), 0.34, r, dur=1.5), 0.15), t, 0.8)
        if i % 2 == 0:
            place(out, pan(pluck(m2f(43), 0.5, r, dur=1.4, bright=0.3, pos=0.15), -0.1), t, 0.5)
        t += beat
        i += 1
    # --- the North End (f1388 -> end): warm pad + music box, thinning into the punchline
    place(out, pad([m2f(43), m2f(47), m2f(50), m2f(55)], END - F(1390) - 0.3, 0.3, r, att=1.0, rel=1.2, warm=1500), F(1390), 1.0)
    mb = [(0, 55), (1, 59), (2, 62), (3, 59), (4, 64), (6, 62), (7, 59), (8, 55), (10, 57), (11, 59), (12, 62), (14, 59)]
    for (b, m) in mb:
        ts = F(1398) + b * beat * 1.5
        if ts < F(1520):
            place(out, pan(musicbox(m2f(m + 12), 0.38, r, dur=1.7), 0.18), ts, 0.8)
    for (dt, m) in [(0.0, 67), (1.1, 64), (2.4, 59), (4.0, 55)]:
        place(out, pan(pluck(m2f(m), 0.5, r, dur=1.6, bright=0.45, pos=0.15), 0.05), F(1440) + dt, 0.75)
    # --- comic sting on "still smell molasses" (f1488): descending glock + triangle + soft timpani
    for (dt, m) in [(0.0, 86), (0.09, 83), (0.18, 79), (0.27, 74)]:
        place(out, pan(glock(m2f(m), 0.5, r, 1.4), 0.22), F(1488) + dt, 0.8)
    place(out, pan(triangle(0.32, r, 1.5), 0.3), F(1488), 0.5)
    place(out, pan(timpani(m2f(43), 0.5, r, 1.6), 0.0), F(1488), 0.7)
    ir = make_ir(1.3, 5, hf=1.4)
    out = out + 0.15 * convolve_st(out, ir)
    return fades(out, 0.0, 0.25)


# ================================================================ sfx
def sfx(N):
    r = rng(23)
    out = np.zeros((2, N))
    END = N / SR
    tt_s = np.arange(N) / SR
    # ---- breeze bed over the whole of Boston, softer in the quiet beats
    amb = breeze(END, r, 0.3, 0.16, 750)
    wlvl = np.interp(tt_s, [0, F(428), F(662), F(755), F(996), F(1189), F(1388), END], [0.4, 0.3, 0.4, 0.3, 0.42, 0.3, 0.38, 0.38])
    out += amb * wlvl[None, :] * 0.5
    # birds: the hook, and the North End in the tail
    place(out, widen(bird_chirps(3.5, r, 0.7), r), F(8), 0.07)
    place(out, widen(bird_chirps(3.0, r, 0.7), r), F(1400), 0.06)
    # ---- shot 3: the leak — molasses drips plopping into a tin can
    for dt in [0.0, 0.9, 1.8, 2.7]:
        place(out, pan(plop(r, 0.9), 0.0), F(470) + dt, 0.5)
    # ---- shot 4: the paint — brush strokes on steel
    place(out, pan(rattle(0.5, r, 24, np.exp(-np.linspace(0, 1, ns(0.5)) * 2), heavy=False), 0.0), F(600), 0.25)
    # ---- shot 6: the burst — a low whoosh, tearing metal, a huge splash
    place(out, pan(whoosh(1.2, r, 0.9, 200, 2500, 0.5, 0.2, 0.05), 0.0), F(766), 0.6)
    place(out, pan(clang(r, 1.0), 0.0), F(768), 0.55)
    place(out, pan(bubbles(1.5, r, 40), 0.0), F(770), 0.5)
    # ---- shot 7: the wave — a low rumble under pounding boots, residents running
    place(out, pan(rumble(F(996) - F(793), r, 0.9), 0.0), F(793), 0.7)
    bt = F(795)
    while bt < F(960):
        place(out, pan(boot(r, 0.9), -0.1 if int(bt * 10) % 2 else 0.1), bt, 0.45)
        bt += 0.24
    # ---- shot 8: the fire station — a crash as the wave hits the house
    place(out, pan(clang(r, 0.9), 0.0), F(1032), 0.5)
    place(out, pan(whoosh(0.9, r, 0.7, 200, 1800, 0.5, 0.2, 0.05), 0.0), F(1032), 0.45)
    place(out, pan(wood_thock(r, 0.9), 0.05), F(1036), 0.5)
    # ---- shot 9: the train — the trestle groans, metal tears, the car lifts
    place(out, pan(creak(1.2, r, 90, 60, modes=[(190, 28, 0.9), (430, 34, 1.0), (760, 38, 0.8), (1180, 42, 0.6)]), 0.0), F(1100), 0.5)
    place(out, pan(clang(r, 0.8), 0.05), F(1112), 0.45)
    # ---- shot 10: the toll — wind only; the street stands quiet
    place(out, pan(whoosh(1.2, r, 0.3, 300, 900, 0.4, 0.15, 0.1), 0.0), F(1200), 0.2)
    # ---- shot 11: the settlement — coins change hands
    place(out, pan(clink(r, 2400, 0.1), -0.15), F(1332), 0.25)
    place(out, pan(clink(r, 2600, 0.08), 0.15), F(1344), 0.2)
    # ---- one soft final bell in the tail, on "still smell molasses"
    place(out, pan(bell(r, 196.0, 0.55), 0.0), F(1498), 0.6)
    return fades(out, 0.01, 0.25)


if __name__ == "__main__":
    voice, outdir = sys.argv[1], sys.argv[2]
    N = voice_len(voice)
    m = music(N)
    s = sfx(N)
    write_wav(f"{outdir}/music.wav", m / max(1e-9, np.abs(m).max()) * 0.5)
    write_wav(f"{outdir}/sfx.wav", s / max(1e-9, np.abs(s).max()) * 0.5)
    print("stems written", N / SR, "s")
