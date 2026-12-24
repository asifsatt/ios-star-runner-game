# Turns the downloaded CC0 tracks into seamless loops: python3 prepare.py <folder with name.ogg> <out folder> [names]
# Each file holds .3 s of lead-in, the loop, then .3 s of run-on, so MP3 padding never lands on the seam.
import sys, json, subprocess as sp, numpy as np
src, out = sys.argv[1:3]; SR = 44100; P = int(.3 * SR); meta = {}
def load(n): return np.frombuffer(sp.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{n}.ogg', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy()
def find(x, bar=0):                     # the best place where the track repeats itself 75 to 105 s later; `bar` (seconds) forces whole four-bar phrases
    m = x.mean(1); H = 2048; w = np.hanning(4096); F = np.array([np.log1p(np.abs(np.fft.rfft(m[i:i + 4096] * w))[2:400]) for i in range(0, len(m) - 4096, H)])
    F -= F.mean(0); F /= np.linalg.norm(F, axis=1, keepdims=True) + 1e-6; k = int(6 * SR / H); best = (-1,)
    for lag in ([round(b * bar * SR / H) for b in range(40, int(125 / bar), 4)] if bar else range(int(75 * SR / H), int(105 * SR / H))):
        d = (F[:-lag] * F[lag:]).sum(1); a = np.convolve(d, np.ones(k) / k, 'valid'); hi = len(a) - int(12 * SR / H); lo = int(8 * SR / H)
        if hi > lo: i = lo + int(a[lo:hi].argmax()); best = max(best, (float(a[i]), i, lag))
    sc, i, lag = best; s = (i + k // 2) * H; n = 1 << 16; r = m[s:s + n];
    if bar: L = round(round(lag * H / SR / bar) * bar * SR); return s, L, sc, 1.
    L0 = lag * H; z = m[s + L0 - 4096:s + L0 + n + 4096]
    c = np.fft.irfft(np.fft.rfft(z, 1 << 18) * np.conj(np.fft.rfft(r, 1 << 18)))[:8193]; L = L0 - 4096 + int(c.argmax())
    q = m[s + L:s + L + n]; return s, L, sc, float((q * r).sum() / np.sqrt((q * q).sum() * (r * r).sum()))
for n in sys.argv[3:] or ['menu', 'glacier', 'foundry', 'synthwave', 'reef', 'crown', 'slampe', 'raceway', 'boss', 'crownboss']:
    x = load(n)
    if n in ('glacier', 'reef', 'synthwave', 'slampe'):
        s, L, a, b = find(x, 2. if n == 'glacier' else 0); X = int(.06 * SR); y = x[s:s + L].copy(); f = np.linspace(0, 1, X)[:, None]; y[:X] = x[s + L:s + L + X] * (1 - f) + y[:X] * f; print(n, 'loop from', round(s / SR, 2), 'match', round(a, 3), round(b, 3))
    else: y = x
    z = np.concatenate([y[-P:], y, y[:P]]); sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'volume=-3dB', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', f'{out}/{n}.mp3'], input=z.astype(np.float32).tobytes(), check=True)
    meta[n] = round(len(y) / SR, 5)
print(json.dumps(meta))
