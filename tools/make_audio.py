#!/usr/bin/env python3
"""Generate small procedural UI sound effects (WAV 16-bit mono) for the Godot build."""
import math, os, random, struct, wave

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'godot', 'raw', 'audio')
SR = 44100
random.seed(7)

def env_ad(i, n, a=0.02, curve=3.0):
    t = i / SR
    at = max(1, int(a * SR))
    e = min(1.0, i / at)
    return e * math.exp(-curve * i / n)

def tone(freq, dur, amp=0.4, a=0.01, curve=4.0, harm=0.0, slide=1.0):
    n = int(dur * SR)
    out = []
    ph = 0.0
    for i in range(n):
        f = freq * (1 + (slide - 1) * i / n)
        ph += 2 * math.pi * f / SR
        v = math.sin(ph) + harm * math.sin(2 * ph) * 0.5
        out.append(v * amp * env_ad(i, n, a, curve))
    return out

def mix(a, b, offset=0.0, gain=1.0):
    o = int(offset * SR)
    if len(a) < len(b) + o: a = a + [0.0] * (len(b) + o - len(a))
    for i, v in enumerate(b): a[o + i] += v * gain
    return a

def noise_burst(dur, amp=0.3, lp=0.18, curve=5.0):
    n = int(dur * SR); out = []; prev = 0.0
    for i in range(n):
        w = random.uniform(-1, 1); prev += (w - prev) * lp
        out.append(prev * amp * env_ad(i, n, 0.005, curve))
    return out

def write(name, data, peak=0.86):
    m = max(1e-6, max(abs(v) for v in data))
    g = min(1.0, peak / m)
    pcm = bytearray()
    for i, v in enumerate(data):
        fade = 1.0
        if i > len(data) - 200: fade = max(0.0, (len(data) - i) / 200.0)
        s = int(max(-1.0, min(1.0, v * g * fade)) * 32767)
        pcm += struct.pack('<h', s)
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
    print(name, len(pcm) // 1024, 'KB', f'{len(data)/SR*1000:.0f}ms')

# soft UI tap
d = mix(tone(760, 0.075, 0.5, 0.002, 6.0, 0.2, 0.72), noise_burst(0.03, 0.25, 0.4, 7.0), 0.0, 0.35)
write('tap.wav', d, 0.6)
# toggle click
d = mix(tone(620, 0.05, 0.4, 0.002, 7.0, 0.15), tone(900, 0.06, 0.35, 0.002, 6.0), 0.045, 0.8)
write('toggle.wav', d, 0.55)
# confirm / positive chime
d = mix(tone(523.25, 0.24, 0.35, 0.004, 4.5), tone(659.25, 0.26, 0.32, 0.004, 4.5), 0.07)
d = mix(d, tone(783.99, 0.36, 0.34, 0.004, 3.5), 0.14)
write('confirm.wav', d, 0.7)
# error / denied
d = mix(tone(196, 0.14, 0.4, 0.004, 2.0, 0.45), tone(155, 0.24, 0.4, 0.004, 3.0, 0.5), 0.11)
write('error.wav', d, 0.62)
# purchase jingle
d = []
for k, (f, off) in enumerate([(523.25, 0.0), (659.25, 0.07), (783.99, 0.14), (1046.5, 0.21), (1318.5, 0.30)]):
    d = mix(d, tone(f, 0.55 - off * 0.3, 0.34, 0.003, 4.2, 0.18), off)
d = mix(d, noise_burst(0.4, 0.05, 0.6, 3.0), 0.22)
write('purchase.wav', d, 0.78)
# transition whoosh
n = int(0.48 * SR); out = []; prev = 0.0; lp = 0.02
for i in range(n):
    t = i / n
    lp = 0.02 + 0.28 * math.sin(math.pi * t) ** 2
    w = random.uniform(-1, 1); prev += (w - prev) * lp
    e = math.sin(math.pi * min(1.0, t * 1.15)) ** 1.7
    out.append(prev * e * 0.5)
write('whoosh.wav', out, 0.5)
# armory open / weapon swap: short metallic servo
d = mix(tone(160, 0.18, 0.35, 0.01, 4.0, 0.5), tone(120, 0.28, 0.3, 0.02, 3.0, 0.4, 0.8), 0.02)
d = mix(d, noise_burst(0.14, 0.12, 0.12, 5.0), 0.0)
write('servo.wav', d, 0.5)
