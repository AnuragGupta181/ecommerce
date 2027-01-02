/** Phone photos run past the 4.5 MB a server function accepts, so a smaller copy is sent. */
const MAX_SIDE = 1600;

export async function shrinkPhoto(file: File): Promise<Blob> {
  const unreadable = new Error("This photo can't be read. Choose a JPG or PNG photo.");
  const image = await createImageBitmap(file).catch(() => {
    throw unreadable;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(unreadable)), "image/jpeg", 0.8));
}
