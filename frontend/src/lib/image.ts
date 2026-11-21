"use client";

/** Shrink a photo to at most `max` px on its long side, as JPEG (phones shoot 12 MP; identifying and storing a product needs ~1.3 MP). */
export async function downscale(source: Blob | HTMLVideoElement, max = 1280): Promise<Blob> {
  let bitmap: ImageBitmap | HTMLVideoElement;
  let w: number;
  let h: number;
  if (source instanceof Blob) {
    bitmap = await createImageBitmap(source);
    w = bitmap.width;
    h = bitmap.height;
  } else {
    bitmap = source;
    w = source.videoWidth;
    h = source.videoHeight;
  }
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ("close" in bitmap) bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the photo"))), "image/jpeg", 0.86),
  );
}
