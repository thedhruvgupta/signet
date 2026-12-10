const sampleRate = 8_000;
const windowSize = 1_024;
const hopSize = 256;
const minSamples = 3 * sampleRate;
const maxFrames = { reference: 9_000, clip: 1_400 } as const;
const maxBytes = { reference: 96 * 1024 * 1024, clip: 20 * 1024 * 1024 } as const;

type AudioRole = keyof typeof maxFrames;

const reversed = new Uint16Array(windowSize);
const windowWeights = new Float64Array(windowSize);
const cosines = new Float64Array(windowSize / 2);
const sines = new Float64Array(windowSize / 2);

for (let index = 0; index < windowSize; index++) {
  reversed[index] = (reversed[index >> 1] >> 1) | ((index & 1) * (windowSize / 2));
  windowWeights[index] = 0.5 - 0.5 * Math.cos(2 * Math.PI * index / (windowSize - 1));
}
for (let index = 0; index < cosines.length; index++) {
  const angle = -2 * Math.PI * index / windowSize;
  cosines[index] = Math.cos(angle);
  sines[index] = Math.sin(angle);
}

function frameCount(sampleCount: number) {
  return Math.max(0, 1 + Math.floor((sampleCount - windowSize) / hopSize));
}

function spectrumReader(samples: Float32Array) {
  const real = new Float64Array(windowSize);
  const imaginary = new Float64Array(windowSize);
  const power = new Float64Array(windowSize / 2);
  const firstBin = Math.ceil(120 * windowSize / sampleRate);
  const lastBin = Math.floor(3_200 * windowSize / sampleRate);

  function peakBin(bin: number) {
    const lower = Math.log(power[bin - 1]);
    const center = Math.log(power[bin]);
    const upper = Math.log(power[bin + 1]);
    const curve = 0.5 * (lower - upper) / (lower - 2 * center + upper);
    const adjusted = Number.isFinite(curve) ? bin + Math.max(-0.5, Math.min(0.5, curve)) : bin;
    return Math.round(adjusted / 2);
  }

  return function hashFrame(frame: number) {
    let energy = 0;
    const offset = frame * hopSize;
    for (let index = 0; index < windowSize; index++) {
      const value = samples[offset + index] * windowWeights[index];
      real[reversed[index]] = value;
      energy += value * value;
    }
    if (!Number.isFinite(energy) || energy < windowSize * 1e-8) return 0;
    imaginary.fill(0);

    for (let size = 2; size <= windowSize; size *= 2) {
      const half = size / 2;
      const step = windowSize / size;
      for (let start = 0; start < windowSize; start += size) {
        for (let index = 0; index < half; index++) {
          const low = start + index;
          const high = low + half;
          const rotation = index * step;
          const r = real[high] * cosines[rotation] - imaginary[high] * sines[rotation];
          const i = real[high] * sines[rotation] + imaginary[high] * cosines[rotation];
          real[high] = real[low] - r;
          imaginary[high] = imaginary[low] - i;
          real[low] += r;
          imaginary[low] += i;
        }
      }
    }

    for (let bin = firstBin - 1; bin <= lastBin + 1; bin++) {
      power[bin] = real[bin] ** 2 + imaginary[bin] ** 2;
    }

    let first = 0;
    for (let bin = firstBin; bin <= lastBin; bin++) {
      if (power[bin] > power[first] && power[bin] > power[bin - 1] && power[bin] >= power[bin + 1]) first = bin;
    }
    if (!first) return 0;

    // Ignore the first peak's neighboring bins and very quiet secondary peaks.
    let second = 0;
    for (let bin = firstBin; bin <= lastBin; bin++) {
      if (Math.abs(bin - first) >= 4 && power[bin] > power[second] &&
          power[bin] > power[bin - 1] && power[bin] >= power[bin + 1]) second = bin;
    }
    if (!second || power[second] < power[first] / 64) return 0;

    // Sorting the two frequencies keeps the key stable when their strengths swap.
    const a = peakBin(first);
    const b = peakBin(second);
    return Math.min(a, b) * 256 + Math.max(a, b);
  };
}

/** Fingerprint mono, 8 kHz PCM. Each value represents one 32 ms frame position. */
export function fingerprintSamples(samples: Float32Array): number[] {
  const count = frameCount(samples.length);
  if (count > maxFrames.reference) throw new Error("Trim the reference to about 4 minutes and 48 seconds.");
  const read = spectrumReader(samples);
  return Array.from({ length: count }, (_, frame) => read(frame));
}

function mixToMono(audio: AudioBuffer) {
  if (audio.numberOfChannels === 1) return audio.getChannelData(0);

  const mono = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel);
    for (let index = 0; index < samples.length; index++) {
      mono[index] += samples[index] / audio.numberOfChannels;
    }
  }
  return mono;
}

export async function extractAudioFingerprint(file: File, role: AudioRole): Promise<number[]> {
  if (!file.size) throw new Error("Choose a nonempty audio file.");
  if (file.size > maxBytes[role]) {
    throw new Error(`Choose a ${role} file under ${maxBytes[role] / (1024 * 1024)} MB.`);
  }
  if (typeof OfflineAudioContext === "undefined") {
    throw new Error("This browser cannot read audio files locally.");
  }

  let audio: AudioBuffer;
  try {
    // The offline context decodes and resamples without opening a playback device.
    audio = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This browser couldn’t decode the file. Try a WAV or MP3 export.");
  }
  if (audio.sampleRate !== sampleRate || audio.numberOfChannels > 8) {
    throw new Error("Export the file as a mono or stereo WAV and try again.");
  }
  if (audio.length < minSamples) throw new Error("Choose audio at least 3 seconds long.");
  const count = frameCount(audio.length);
  if (count > maxFrames[role]) {
    const limit = role === "reference" ? "4 minutes and 48 seconds" : "45 seconds";
    throw new Error(`Trim the ${role} to about ${limit} or less.`);
  }

  const read = spectrumReader(mixToMono(audio));
  const hashes = new Array<number>(count);
  const informative = new Set<number>();
  for (let frame = 0; frame < count; frame++) {
    const hash = read(frame);
    hashes[frame] = hash;
    if (hash) informative.add(hash);
    // Yield periodically so the browser can render and handle input during a long reference.
    if ((frame + 1) % 256 === 0) await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  if (informative.size < 8) {
    throw new Error("There weren’t enough distinct sounds to compare. Choose a clearer or longer section.");
  }
  return hashes;
}
