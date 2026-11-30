"""Makes the water sound set (needs numpy and ffmpeg). Run: python3 make.py ../../assets/sounds

water-pour.wav       - a short pour into a glass: a cup or a glass was added
water-pour-long.wav  - a longer pour, glugs first: a bottle was added
water-goal.wav       - three clear drops going up: the day's water goal was reached
water-undo.wav       - one soft low drop: the last drink was taken back

The pours are cut from a real recording (see source/CREDITS.md); the drops are generated."""
import numpy as np, subprocess, sys, wave
from pathlib import Path

SR = 44100
HERE = Path(__file__).parent
out = Path(sys.argv[1])


def t_of(seconds):
    return np.arange(int(SR * seconds)) / SR


def recording(name, start, length):
    """A piece of a source recording, with rumble and hiss taken out."""
    # The whole file is cleaned before cutting, so the noise remover has settled by the time the piece starts.
    clean = 'highpass=f=110,highpass=f=110,afftdn=nr=14:nf=-55:tn=1,lowpass=f=14000'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(HERE / 'source' / name), '-af', clean,
                          '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    return x[int(start * SR):int((start + length) * SR)]


def save(name, x, loudness, fade_in, fade_out):
    """Sets the average level (dBFS), rounds off the sharpest peaks, fades the ends and writes 16-bit mono."""
    x = x * 10 ** (loudness / 20) / np.sqrt(np.mean(x ** 2))
    knee, top = 0.5, 0.84  # untouched below the knee, never above the top (-1.5 dBFS)
    over = np.abs(x) > knee
    x[over] = np.sign(x[over]) * (knee + (top - knee) * np.tanh((np.abs(x[over]) - knee) / (top - knee)))
    a, b = int(SR * fade_in), int(SR * fade_out)
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    with wave.open(str(out / name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(np.round(x * 32767).astype(np.int16).tobytes())


save('water-pour.wav', recording('pour-into-glass.ogg', 6.84, 1.10), -21, 0.025, 0.40)
save('water-pour-long.wav', recording('pour-into-glass.ogg', 5.96, 1.95), -21, 0.025, 0.55)


# A water drop rings like the small air bubble it traps: a pure tone that rises a little as it dies away,
# after a very short tick where it hits the surface.
def drop(freq, rise=0.35, ring=0.07, length=0.45):
    t = t_of(length)
    f = freq * (1 + rise * (1 - np.exp(-t / 0.045)))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / ring) * np.minimum(1, t / 0.0025)
    tick = np.diff(np.random.default_rng(int(freq)).standard_normal(len(t) + 1)) * np.exp(-t / 0.0025) * 0.06
    # eased to silence over its last stretch, so there is no click where it stops
    end = int(SR * length * 0.4)
    ping = tone + tick
    ping[-end:] *= np.cos(np.linspace(0, np.pi / 2, end)) ** 2
    return ping


def room(x, tail=0.5, wet=0.16):
    """A small bright room around the drops: a short burst of fading noise as the echo."""
    t = t_of(tail)
    echo = np.random.default_rng(11).standard_normal(len(t)) * np.exp(-t / (tail * 0.22))
    echo[:int(SR * 0.012)] = 0
    echo = np.convolve(echo, np.ones(6) / 6, mode='same')
    echo /= np.sqrt(np.sum(echo ** 2))
    dry = np.concatenate([x, np.zeros(len(t) - 1)])
    return dry + wet * np.convolve(x, echo)


def sequence(length, notes):
    x = np.zeros(int(SR * length))
    for start, freq, amp in notes:
        d = drop(freq, ring=0.085) * amp
        a = int(start * SR)
        x[a:a + len(d)] += d[:len(x) - a]
    return x


# G5, B5, D6: a major chord, so it sounds finished.
save('water-goal.wav', room(sequence(0.85, [(0.0, 784.0, 0.75), (0.13, 987.8, 0.85), (0.28, 1174.7, 1.0)])), -20, 0.002, 0.35)
save('water-undo.wav', room(drop(430, rise=0.18, ring=0.05, length=0.25), tail=0.25, wet=0.08), -23, 0.002, 0.12)
