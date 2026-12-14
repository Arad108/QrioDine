import { findSilhouette, frameDish, MASK_SIZE, type Silhouette } from './silhouette';

const PHOTO_SIZE = 768;

export interface DishAsset {
  /** Square photo, cropped to the dish, with the background already transparent. */
  cutout: HTMLCanvasElement;
  /** The same crop at mask resolution. */
  pixels: Uint8ClampedArray;
  silhouette: Silhouette;
}

function createCanvas(size: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = size;
  element.height = size;
  const context = element.getContext('2d', { willReadFrequently: size === MASK_SIZE });
  if (!context) throw new Error('2D canvas is unavailable');
  context.imageSmoothingQuality = 'high';
  return context;
}

/** Loads a dish photo and prepares everything the reveal needs. Rejects if it cannot be used. */
export async function loadDish(url: string): Promise<DishAsset> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();

  // Letterbox to a square, so wide images such as logos are never cut off.
  const { naturalWidth, naturalHeight } = image;
  const isPhoto = Math.min(naturalWidth, naturalHeight) / Math.max(naturalWidth, naturalHeight) > 0.7;
  const side = isPhoto ? Math.min(naturalWidth, naturalHeight) : Math.max(naturalWidth, naturalHeight);
  const left = (naturalWidth - side) / 2;
  const top = (naturalHeight - side) / 2;

  const whole = createCanvas(MASK_SIZE);
  whole.drawImage(image, left, top, side, side, 0, 0, MASK_SIZE, MASK_SIZE);
  const { source, mask } = findSilhouette(whole.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data);
  const frame = frameDish(mask);

  const maskCanvas = createCanvas(MASK_SIZE);
  const maskImage = maskCanvas.createImageData(MASK_SIZE, MASK_SIZE);
  mask.forEach((value, i) => (maskImage.data[i * 4 + 3] = value * 255));
  maskCanvas.putImageData(maskImage, 0, 0);

  const drawCrop = (context: CanvasRenderingContext2D, size: number) => {
    const crop = (source: CanvasImageSource, x: number, y: number, width: number) =>
      context.drawImage(
        source,
        x + frame.left * width,
        y + frame.top * width,
        frame.size * width,
        frame.size * width,
        0,
        0,
        size,
        size,
      );
    crop(image, left, top, side);
    if (source === 'alpha') return;
    context.globalCompositeOperation = 'destination-in';
    crop(maskCanvas.canvas, 0, 0, MASK_SIZE);
  };

  const cutout = createCanvas(PHOTO_SIZE);
  drawCrop(cutout, PHOTO_SIZE);
  const small = createCanvas(MASK_SIZE);
  drawCrop(small, MASK_SIZE);
  const pixels = small.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;
  const croppedMask = new Float32Array(MASK_SIZE * MASK_SIZE).map((_, i) => (pixels[i * 4 + 3] ?? 0) / 255);

  return { cutout: cutout.canvas, pixels, silhouette: { source, mask: croppedMask } };
}
