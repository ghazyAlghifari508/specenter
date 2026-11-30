import {
  AvatarReferenceSchema,
  MAX_AVATAR_DATA_URL_LENGTH,
  MAX_AVATAR_EDGE,
  type AvatarMimeType,
  type AvatarReference,
} from '@/schemas/account'

/**
 * Local photo policy (prototype technical limits, not FigCraft requirements):
 * - accept JPEG, PNG, and WebP only;
 * - verify the actual file signature, not just the filename or MIME label;
 * - reject source files over 8 MB;
 * - resize the longest edge to 256px, preserving aspect ratio;
 * - encode WebP (PNG fallback) and refuse output above the bounded avatar size.
 */
export const PROFILE_PHOTO_MAX_SOURCE_BYTES = 8 * 1024 * 1024
export const PROFILE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
const SIGNATURE_BYTES = 16

export type PhotoValidationFailure = 'empty' | 'too-large' | 'unsupported' | 'unexpected-content'

export type PhotoValidationResult =
  | { ok: true; mimeType: AvatarMimeType }
  | { ok: false; reason: PhotoValidationFailure }

export type PhotoPreparationFailure = PhotoValidationFailure | 'decode' | 'storage-size'

export type PhotoPreparationResult =
  | { ok: true; avatar: AvatarReference }
  | { ok: false; reason: PhotoPreparationFailure }

export interface ProfilePhotoPreview {
  fileName: string
  avatar: AvatarReference
}

function startsWithBytes(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) {
    return false
  }
  return signature.every((value, index) => bytes[index] === value)
}

export function sniffImageMime(bytes: Uint8Array): AvatarMimeType | null {
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg'
  }
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png'
  }
  if (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

export async function validatePhotoFile(file: File): Promise<PhotoValidationResult> {
  if (file.size <= 0) {
    return { ok: false, reason: 'empty' }
  }
  if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
    return { ok: false, reason: 'too-large' }
  }

  const declaredType = file.type.trim().toLowerCase()
  const declaredSupported =
    declaredType === 'image/jpeg' || declaredType === 'image/png' || declaredType === 'image/webp'
  if (declaredType.length > 0 && !declaredSupported) {
    return { ok: false, reason: 'unsupported' }
  }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.slice(0, SIGNATURE_BYTES).arrayBuffer())
  } catch {
    return { ok: false, reason: 'unexpected-content' }
  }

  const sniffed = sniffImageMime(bytes)
  if (sniffed === null) {
    return {
      ok: false,
      reason: declaredSupported ? 'unexpected-content' : 'unsupported',
    }
  }
  if (declaredSupported && declaredType !== sniffed) {
    return { ok: false, reason: 'unexpected-content' }
  }

  return { ok: true, mimeType: sniffed }
}

interface DecodedPhoto {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

function decodeWithImageElement(file: File): Promise<DecodedPhoto> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    const releaseObjectUrl = () => {
      URL.revokeObjectURL(objectUrl)
    }

    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release: releaseObjectUrl,
      })
    }
    image.onerror = () => {
      releaseObjectUrl()
      reject(new Error('image-decode-failed'))
    }
    image.src = objectUrl
  })
}

async function decodePhoto(file: File): Promise<DecodedPhoto> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => {
        bitmap.close()
      },
    }
  }
  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('image-decoding-unavailable')
  }
  return decodeWithImageElement(file)
}

function estimateBase64ByteSize(dataUrl: string): number {
  const separator = dataUrl.indexOf(',')
  if (separator < 0) {
    return 0
  }
  const payload = dataUrl.slice(separator + 1)
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding)
}

export async function prepareProfilePhoto(file: File): Promise<PhotoPreparationResult> {
  const validation = await validatePhotoFile(file)
  if (!validation.ok) {
    return validation
  }

  let decoded: DecodedPhoto
  try {
    decoded = await decodePhoto(file)
  } catch {
    return { ok: false, reason: 'decode' }
  }

  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      return { ok: false, reason: 'decode' }
    }

    const longestEdge = Math.max(decoded.width, decoded.height)
    const scale = Math.min(1, MAX_AVATAR_EDGE / longestEdge)
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      return { ok: false, reason: 'decode' }
    }
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(decoded.source, 0, 0, width, height)

    const webpDataUrl = canvas.toDataURL('image/webp', 0.9)
    const dataUrl = webpDataUrl.startsWith('data:image/webp')
      ? webpDataUrl
      : canvas.toDataURL('image/png')

    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      return { ok: false, reason: 'storage-size' }
    }

    const mimeType: AvatarMimeType = dataUrl.startsWith('data:image/webp')
      ? 'image/webp'
      : 'image/png'
    const candidate = {
      kind: 'local-image' as const,
      dataUrl,
      mimeType,
      width,
      height,
      byteSize: estimateBase64ByteSize(dataUrl),
    }
    const avatar = AvatarReferenceSchema.safeParse(candidate)
    if (!avatar.success) {
      return { ok: false, reason: 'storage-size' }
    }
    return { ok: true, avatar: avatar.data }
  } catch {
    return { ok: false, reason: 'decode' }
  } finally {
    decoded.release()
  }
}
