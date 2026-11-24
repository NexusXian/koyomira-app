const MAX_INPUT_BYTES = 20 * 1024 * 1024
const AVATAR_SIZE = 512

/** Center-crops the image to a square and re-encodes it as a WebP data URL. */
export async function fileToAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Not an image')
  if (file.size > MAX_INPUT_BYTES) throw new Error('Image too large')
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const size = Math.min(AVATAR_SIZE, side)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size
    )
    return canvas.toDataURL('image/webp', 0.85)
  } finally {
    bitmap.close()
  }
}
