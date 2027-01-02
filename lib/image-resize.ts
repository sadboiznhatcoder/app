/**
 * Client-side image resize helper before uploading to /api/admin/upload.
 * Caps longest dimension at 1600px and prefers WebP output while preserving orientation.
 */
export async function resizeImageForUpload(
  file: File,
  maxDim = 1600,
  quality = 0.85
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource | null = null;
    let closeBitmap: (() => void) | null = null;

    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        drawSource = bitmap;
        closeBitmap = () => bitmap.close();
      } catch {
        // Fallback to HTMLImageElement below
      }
    }

    if (!drawSource) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("decode_failed"));
          el.src = objectUrl;
        });
        sourceWidth = img.naturalWidth || img.width;
        sourceHeight = img.naturalHeight || img.height;
        drawSource = img;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    if (!sourceWidth || !sourceHeight) {
      closeBitmap?.();
      return file;
    }

    const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    // Skip re-encoding if already small WebP under 1MB
    if (scale === 1 && file.type === "image/webp" && file.size <= 1024 * 1024) {
      closeBitmap?.();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      closeBitmap?.();
      return file;
    }

    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);
    closeBitmap?.();

    const toBlob = (mime: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let blob = await toBlob("image/webp");
    let outMime = "image/webp";
    let ext = ".webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob("image/jpeg");
      outMime = "image/jpeg";
      ext = ".jpg";
    }

    if (!blob || blob.size === 0) {
      return file;
    }

    const nextName = file.name.replace(/\.[^.]+$/, "") + ext;
    return new File([blob], nextName, { type: outMime });
  } catch {
    return file;
  }
}
