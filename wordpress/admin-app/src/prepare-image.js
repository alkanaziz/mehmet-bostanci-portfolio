// Prepares an image in the browser before the upload: at most 3000 px, sRGB. Big
// scans (30 MB, 6000 x 8000 px) would otherwise exceed the memory of the webhosting.

const MAX_SIDE = 3000;
const KEEP_BELOW = 5 * 1024 * 1024;
const KEEP_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Safe file name; the artwork address comes from the caption, not from this. */
function fileName(name, type) {
  const base = name
    .replace(/\.[^.]*$/, "")
    .replace(/ä/gi, "ae").replace(/ö/gi, "oe").replace(/ü/gi, "ue").replace(/ß/g, "ss")
    .replace(/ı/g, "i")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `${base || "eser"}.${{ "image/png": "png", "image/webp": "webp" }[type] || "jpg"}`;
}

function draw(source, width, height, background) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function hasTransparency(bitmap) {
  const { data } = draw(bitmap, 64, 64).getContext("2d").getImageData(0, 0, 64, 64);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

export async function prepareImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Bu dosya açılamadı. JPG, PNG veya WebP dosyası seçin.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= KEEP_BELOW && KEEP_TYPES.includes(file.type)) {
    bitmap.close();
    return { blob: file, name: fileName(file.name, file.type) };
  }
  // Transparent images (logos) stay PNG, everything else becomes a JPEG.
  const type = file.type !== "image/jpeg" && hasTransparency(bitmap) ? "image/png" : "image/jpeg";
  const canvas = draw(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale), type === "image/jpeg" && "#fff");
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
  if (!blob) throw new Error("Görsel küçültülemedi. Daha küçük bir dosya deneyin.");
  return { blob, name: fileName(file.name, type) };
}
