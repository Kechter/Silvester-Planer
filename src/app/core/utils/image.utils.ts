export interface CompressedImage {
  blob: Blob;
  dataUrl: string;
}

/**
 * Compresses and optionally center-crops an image file to JPEG in the browser
 * so avatars, trip covers, and gallery photos stay lightweight.
 */
export async function compressImage(
  file: File,
  options: { maxSize: number; squareCrop?: boolean; quality?: number }
): Promise<CompressedImage> {
  const quality = options.quality ?? 0.82;
  const maxSize = options.maxSize;

  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  let dw = srcW;
  let dh = srcH;

  if (options.squareCrop) {
    const side = Math.min(srcW, srcH);
    sx = Math.floor((srcW - side) / 2);
    sy = Math.floor((srcH - side) / 2);
    sw = side;
    sh = side;
    const targetSide = Math.min(side, maxSize);
    dw = targetSide;
    dh = targetSide;
  } else if (srcW > maxSize || srcH > maxSize) {
    if (srcW >= srcH) {
      dw = maxSize;
      dh = Math.round((srcH * maxSize) / srcW);
    } else {
      dh = maxSize;
      dw = Math.round((srcW * maxSize) / srcH);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, dw);
  canvas.height = Math.max(1, dh);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas-Kontext nicht verfügbar.');
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Bildkomprimierung fehlgeschlagen.'))),
      'image/jpeg',
      quality
    );
  });

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { blob, dataUrl };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Das Bild konnte nicht geladen werden.'));
    };
    img.src = objectUrl;
  });
}
