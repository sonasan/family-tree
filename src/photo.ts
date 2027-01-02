const SIZE = 320;

/**
 * Turns any picture into a small square JPEG: quick to load in a large tree, and
 * without the location and camera details that phones store inside photos.
 */
export async function toProfilePhoto(file: File): Promise<Blob> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new Error("That file could not be opened as a picture. Try a JPG or PNG.");
  }
  const side = Math.min(picture.width, picture.height);
  const left = (picture.width - side) / 2;
  // In tall photos the face is usually above the middle.
  const top = (picture.height - side) / 4;

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(picture, left, top, side, side, 0, 0, SIZE, SIZE);
  picture.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("That picture could not be saved."))),
      "image/jpeg",
      0.85
    )
  );
}
