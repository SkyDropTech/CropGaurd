import { afterEach, describe, expect, it, vi } from 'vitest'
import { preparePhoto } from './imageUtils.js'

describe('preparePhoto', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects unsupported MIME types such as SVG or text', async () => {
    const svgFile = new File(['<svg></svg>'], 'leaf.svg', { type: 'image/svg+xml' })
    await expect(preparePhoto(svgFile)).rejects.toThrow('image-only')

    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await expect(preparePhoto(textFile)).rejects.toThrow('image-only')
  })

  it('accepts Android camera files with empty MIME type and .jpg filename', async () => {
    const mockContext = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray([120, 120, 120, 255]),
      })),
    }
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockContext,
          toDataURL: () => 'data:image/jpeg;base64,ZmFrZQ==',
          toBlob: (cb: BlobCallback) => cb(new Blob(['fake'], { type: 'image/jpeg' })),
        } as unknown as HTMLCanvasElement
      }
      return document.createElementNS('http://www.w3.org/1999/xhtml', tag)
    })

    class MockImage {
      naturalWidth = 400
      naturalHeight = 400
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('Image', MockImage)

    const androidCameraFile = new File(['abc'], 'IMG_20261218.jpg', { type: '' })
    const result = await preparePhoto(androidCameraFile)
    expect(result.name).toBe('IMG_20261218.jpg')
    expect(result.width).toBe(400)

    vi.unstubAllGlobals()
  })

  it('rejects files larger than 15 MB', async () => {
    const bigFile = new File(['x'], 'huge.jpg', { type: 'image/jpeg' })
    Object.defineProperty(bigFile, 'size', { value: 16 * 1024 * 1024 })
    await expect(preparePhoto(bigFile)).rejects.toThrow('image-too-large')
  })

  it('processes valid JPEG and flags low-resolution dimensions', async () => {
    const mockContext = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray([120, 120, 120, 255]),
      })),
    }
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockContext,
          toDataURL: () => 'data:image/jpeg;base64,ZmFrZQ==',
          toBlob: (cb: BlobCallback) => cb(new Blob(['fake'], { type: 'image/jpeg' })),
        } as unknown as HTMLCanvasElement
      }
      return document.createElementNS('http://www.w3.org/1999/xhtml', tag)
    })

    class MockImage {
      naturalWidth = 100
      naturalHeight = 100
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('Image', MockImage)

    const validFile = new File(['abc'], 'leaf.jpg', { type: 'image/jpeg' })
    const result = await preparePhoto(validFile)

    expect(result.name).toBe('leaf.jpg')
    expect(result.width).toBe(100)
    expect(result.height).toBe(100)
    expect(result.qualityWarnings).toContain('low-resolution')
    expect(result.src).toBe('data:image/jpeg;base64,ZmFrZQ==')
    expect(result.blob).toBeInstanceOf(Blob)

    vi.unstubAllGlobals()
  })
})
