"use client";

/** Barcodes via the browser's built-in BarcodeDetector (Chrome on Android and macOS). */

interface DetectedBarcode {
  rawValue: string;
  format: string;
}
interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"];
let detector: BarcodeDetectorLike | null | undefined;

function getDetector(): BarcodeDetectorLike | null {
  if (detector !== undefined) return detector;
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  try {
    detector = Ctor ? new Ctor({ formats: FORMATS }) : null;
  } catch {
    detector = null;
  }
  return detector;
}

export const barcodeSupported = () => getDetector() !== null;

export async function detectBarcode(source: ImageBitmapSource): Promise<string | null> {
  const d = getDetector();
  if (!d) return null;
  try {
    const codes = await d.detect(source);
    const code = codes.find((c) => /^\d{8,14}$/.test(c.rawValue));
    return code?.rawValue ?? null;
  } catch {
    return null;
  }
}
