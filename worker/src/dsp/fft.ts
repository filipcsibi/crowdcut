/** Minimal radix-2 FFT + log-magnitude spectrogram. No dependencies. */

export class FFT {
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly rev: Uint32Array;
  readonly re: Float32Array;
  readonly im: Float32Array;

  constructor(readonly size: number) {
    if (size & (size - 1)) throw new Error("FFT size must be a power of two");
    this.cos = new Float32Array(size / 2);
    this.sin = new Float32Array(size / 2);
    for (let i = 0; i < size / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size);
      this.sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
    const bits = Math.log2(size);
    this.rev = new Uint32Array(size);
    for (let i = 0; i < size; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
  }

  /** Transforms this.re / this.im in place. */
  transform() {
    const { size, re, im, rev, cos, sin } = this;
    for (let i = 0; i < size; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= size; len <<= 1) {
      const half = len >> 1;
      const step = size / len;
      for (let i = 0; i < size; i += len) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step];
          const s = sin[k * step];
          const a = i + k;
          const b = a + half;
          const tr = re[b] * c + im[b] * s;
          const ti = im[b] * c - re[b] * s;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

export type Spectrogram = {
  /** frames x bins, row-major, log-magnitude */
  data: Float32Array;
  frames: number;
  bins: number;
  hop: number;
  sampleRate: number;
};

export function spectrogram(samples: Float32Array, sampleRate: number, size: number, hop: number): Spectrogram {
  const fft = new FFT(size);
  const bins = size / 2;
  const frames = Math.max(0, Math.floor((samples.length - size) / hop) + 1);
  const data = new Float32Array(frames * bins);
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));

  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    for (let i = 0; i < size; i++) {
      fft.re[i] = samples[off + i] * window[i];
      fft.im[i] = 0;
    }
    fft.transform();
    const row = f * bins;
    for (let b = 0; b < bins; b++) {
      data[row + b] = Math.log(1e-6 + fft.re[b] * fft.re[b] + fft.im[b] * fft.im[b]);
    }
  }
  return { data, frames, bins, hop, sampleRate };
}
