import sharp from 'sharp'

/**
 * A photo or scan of a handwritten signature, made ready to lie on a document: the light paper becomes
 * transparent, the ink stays (darkened a little), the empty margins are cut and the image is at most
 * 600×240. Returns a PNG.
 */
export async function cleanSignatureImage(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const px = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length)
  // the paper's brightness: a light background (photo, scan) varies, so take the image's own light level
  // (only visible pixels: a PNG may already have a transparent background)
  let sum = 0
  let seen = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 20) continue
    sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    seen++
  }
  const mean = seen ? sum / seen : 255
  // mostly transparent already (a cut-out signature): keep every visible pixel that is not near-white
  const cut = seen < (px.length / 4) * 0.5 ? 230 : Math.min(200, mean - 40)
  let ink = 0
  for (let i = 0; i < px.length; i += 4) {
    const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    if (px[i + 3] < 20 || y >= cut) {
      px[i + 3] = 0
    } else {
      ink++
      // soft edge between ink and paper, the ink a bit darker
      px[i + 3] = Math.min(px[i + 3], Math.round(255 * Math.min(1, (cut - y) / 40)))
      px[i] = Math.round(px[i] * 0.6)
      px[i + 1] = Math.round(px[i + 1] * 0.6)
      px[i + 2] = Math.round(px[i + 2] * 0.6)
    }
  }
  if (ink < 50) throw new Error("Rasmda imzo topilmadi: oq qog'ozdagi imzoni aniq suratga oling")
  return sharp(Buffer.from(px.buffer, px.byteOffset, px.length), { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim({ threshold: 1 })
    .resize({ width: 600, height: 240, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer()
}
