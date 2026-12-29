/** Local pixel re-encoding strips EXIF/GPS; the server still validates every byte. */
export async function prepareImage(original: File): Promise<File> {
  if (!original.type.startsWith('image/') || original.size > 40 * 1024 * 1024) return original
  let bitmap: ImageBitmap | undefined
  const canvas = document.createElement('canvas')
  try {
    bitmap = await createImageBitmap(original, { imageOrientation: 'from-image' })
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40_000_000)
      return original
    const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return original
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const encode = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.8))
    let blob = await encode('image/webp')
    if (!blob?.size || blob.type !== 'image/webp') {
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      blob = await encode('image/jpeg')
    }
    if (!blob?.size || !['image/webp', 'image/jpeg'].includes(blob.type)) return original
    return new File(
      [blob],
      `${original.name.replace(/\.[^.]*$/, '')}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`,
      { type: blob.type },
    )
  } catch {
    return original
  } finally {
    bitmap?.close()
    canvas.width = canvas.height = 0
  }
}
