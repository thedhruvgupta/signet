const imageTypes = ["image/jpeg", "image/png", "image/webp"];
export const merchImageTypes = imageTypes.join(",");

const sampleSize = 32;
const frequencyCount = 7;
const regionCount = 4;
const regionSize = sampleSize / regionCount;
const maxBytes = 16_000_000;
const maxPixels = 25_000_000;
const cosine = Array.from({ length: frequencyCount }, (_, frequency) =>
  Array.from({ length: sampleSize }, (_, position) =>
    Math.cos((2 * position + 1) * frequency * Math.PI / (2 * sampleSize))));

export function perceptualImageHash(pixels: Uint8ClampedArray): string {
  const luminance = Array.from({ length: sampleSize * sampleSize }, (_, index) => {
    const offset = index * 4;
    return 0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2];
  });
  // Keep the low spatial frequencies and omit overall brightness.
  const coefficients: number[] = [];
  for (let vertical = 0; vertical < frequencyCount; vertical++) {
    for (let horizontal = 0; horizontal < frequencyCount; horizontal++) {
      if (vertical === 0 && horizontal === 0) continue;
      let sum = 0;
      for (let y = 0; y < sampleSize; y++) {
        for (let x = 0; x < sampleSize; x++) {
          sum += luminance[y * sampleSize + x] * cosine[vertical][y] * cosine[horizontal][x];
        }
      }
      const normalized = vertical === 0 || horizontal === 0 ? sum * Math.SQRT1_2 : sum;
      coefficients.push(Math.abs(normalized) < 1e-7 ? 0 : normalized);
    }
  }
  const sorted = [...coefficients].sort((first, second) => first - second);
  const median = sorted[Math.floor(sorted.length / 2)];
  let hash = 0n;
  for (const coefficient of coefficients) {
    hash = (hash << 1n) | BigInt(coefficient > median);
  }
  // Coarse light and dark regions distinguish simple layouts with few frequency peaks.
  const regions = new Float64Array(regionCount * regionCount);
  for (let y = 0; y < sampleSize; y++) {
    for (let x = 0; x < sampleSize; x++) {
      const region = Math.floor(y / regionSize) * regionCount + Math.floor(x / regionSize);
      regions[region] += luminance[y * sampleSize + x];
    }
  }
  const mean = regions.reduce((sum, region) => sum + region, 0) / regions.length;
  for (const region of regions) {
    hash = (hash << 1n) | BigInt(region > mean + 1e-7);
  }
  return hash.toString(16).padStart(16, "0");
}

export async function fingerprintImageFile(file: File, label: string, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  if (!file.size || file.size > maxBytes) throw new Error(`Choose a nonempty ${label} image up to 16 MB.`);
  const supported = file.type ? imageTypes.includes(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!supported) throw new Error(`Choose a JPEG, PNG, or WebP for the ${label}.`);

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error(`Couldn’t read the ${label}. Try saving it as a new JPEG, PNG, or WebP.`);
    }
    signal.throwIfAborted();
    if (image.naturalWidth * image.naturalHeight > maxPixels) {
      throw new Error(`Resize the ${label} to 25 megapixels or less and try again.`);
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = sampleSize;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Image comparison is unavailable in this browser.");
    context.fillStyle = "white";
    context.fillRect(0, 0, sampleSize, sampleSize);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, sampleSize, sampleSize);
    return perceptualImageHash(context.getImageData(0, 0, sampleSize, sampleSize).data);
  } finally {
    URL.revokeObjectURL(url);
  }
}
