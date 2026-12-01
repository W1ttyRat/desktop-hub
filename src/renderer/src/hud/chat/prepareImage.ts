// Turns a pasted or dropped file into an image that can be sent, downscaling and re-encoding large ones.
import {
  fitWithin,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MAX_SOURCE_BYTES,
  sniffImageType,
  type ChatImage,
  type ImageType,
  type ImageUpload,
} from "@shared/chat/images";

const base64Of = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(blob);
  });

function encode(
  source: ImageBitmap,
  edge: number,
  type: ImageType,
): Promise<Blob | null> {
  const size = fitWithin(source.width, source.height, edge);
  const canvas = document.createElement("canvas");
  Object.assign(canvas, size);
  const g = canvas.getContext("2d")!;
  // JPEG has no transparency: without a background it would turn black.
  if (type === "image/jpeg") {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, size.width, size.height);
  }
  g.drawImage(source, 0, 0, size.width, size.height);
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/** An image within the limits is kept as it is; a re-encoded GIF keeps only its first frame. */
export async function prepareImage(file: File): Promise<ChatImage> {
  if (file.size > MAX_SOURCE_BYTES)
    throw new Error(`${file.name} is larger than 30 MB.`);
  const type = sniffImageType(
    new Uint8Array(await file.slice(0, 12).arrayBuffer()),
  );
  if (!type)
    throw new Error(`${file.name} is not a PNG, JPG, GIF or WebP image.`);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} could not be read as an image.`);
  });
  try {
    if (
      file.size <= MAX_IMAGE_BYTES &&
      Math.max(bitmap.width, bitmap.height) <= MAX_IMAGE_EDGE
    )
      return { mediaType: type, base64: await base64Of(file) };
    for (let edge = MAX_IMAGE_EDGE; edge >= 500; edge = Math.round(edge * 0.75)) {
      // PNG first: it keeps screenshot text sharp.
      for (const out of ["image/png", "image/jpeg"] as const) {
        const blob = await encode(bitmap, edge, out);
        if (blob && blob.size <= MAX_IMAGE_BYTES)
          return { mediaType: out, base64: await base64Of(blob) };
      }
    }
    throw new Error(`${file.name} is too large to send.`);
  } finally {
    bitmap.close();
  }
}

export const toUpload = (i: ChatImage): ImageUpload => ({
  mediaType: i.mediaType,
  data: Uint8Array.from(atob(i.base64), (c) => c.charCodeAt(0)),
});

export const imageSrc = (i: ChatImage): string =>
  `data:${i.mediaType};base64,${i.base64}`;
