const LONGEST_SIDE = 1200;

/**
 * Phone photos are many megabytes; guests on mobile data only need a small one.
 * WebP keeps the transparent background of cut-out dishes. Browsers that cannot write it
 * give back a PNG, which would be huge for a photo, so those get a JPEG instead.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a photo we can read. Please use a JPG, PNG or WebP.');
  });
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const save = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  const webp = await save('image/webp');
  const result =
    webp?.type === 'image/webp' || file.type === 'image/png' ? webp : await save('image/jpeg');
  if (!result) throw new Error('This photo could not be prepared. Please try another one.');
  return result;
}
