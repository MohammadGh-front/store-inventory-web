import { afterEach, expect, it, vi } from 'vitest'
import { prepareImage } from './image-compression'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('resizes camera/gallery photos, re-encodes metadata-free WebP and releases the bitmap', async () => {
  const close = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 4000, height: 3000, close })),
  )
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    callback,
    type,
    quality,
  ) {
    expect(this.width).toBe(1080)
    expect(this.height).toBe(810)
    expect(quality).toBe(0.8)
    callback(new Blob(['encoded pixels'], { type }))
  })
  const original = new File(['x'.repeat(5000)], 'camera.jpg', { type: 'image/jpeg' })
  const prepared = await prepareImage(original)
  expect(prepared.type).toBe('image/webp')
  expect(prepared.name).toBe('camera.webp')
  expect(prepared.size).toBeLessThan(original.size)
  expect(close).toHaveBeenCalledOnce()
  expect(drawImage).toHaveBeenCalled()
})

it('falls back to the original when decoding or compression is unsupported', async () => {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => {
      throw new Error('unsupported')
    }),
  )
  const original = new File(['photo'], 'gallery.jpg', { type: 'image/jpeg' })
  expect(await prepareImage(original)).toBe(original)
})

it('uses metadata-free JPEG when the browser cannot encode WebP', async () => {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 800, height: 1200, close: vi.fn() })),
  )
  const fillRect = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
    fillRect,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob(['pixels'], { type: type === 'image/webp' ? 'image/png' : 'image/jpeg' })),
  )
  const prepared = await prepareImage(new File(['png'], 'gallery.png', { type: 'image/png' }))
  expect(prepared.type).toBe('image/jpeg')
  expect(prepared.name).toBe('gallery.jpg')
  expect(fillRect).toHaveBeenCalled()
})
