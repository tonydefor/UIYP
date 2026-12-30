export type CreditFileKind = 'json' | 'text' | 'pdf' | 'docx' | 'doc' | 'image' | 'heic' | 'unknown'

export type CreditFileExtractResult = {
  kind: CreditFileKind
  text: string
  preview: string
  usedOcr: boolean
  warnings: string[]
  error: string | null
  confirmedScore?: number
  scoreConfidence?: number
}

type ProgressFn = (message: string) => void

type OcrWord = {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

const DOC_MESSAGE =
  'This looks like a legacy Word .doc file. Save it as PDF or DOCX, then import that file. The original file was not read as text.'

const SCAN_DPI = 250
const MAX_CANVAS_SIDE = 3200
const SCORE_CROP = { x: 0.023, y: 0.376, w: 0.178, h: 0.064 }
const SCORE_CROP_TIGHT = { x: 0.062, y: 0.389, w: 0.088, h: 0.041 }

function extensionOf(name: string): string {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/)
  return match?.[1] ?? ''
}

export function classifyCreditFile(file: { name: string; type: string }): CreditFileKind {
  const ext = extensionOf(file.name)
  const type = file.type.toLowerCase()
  if (ext === 'json' || type === 'application/json') return 'json'
  if (ext === 'txt' || type === 'text/plain') return 'text'
  if (ext === 'pdf' || type === 'application/pdf') return 'pdf'
  if (ext === 'docx' || type.includes('wordprocessingml')) return 'docx'
  if (ext === 'doc' || type === 'application/msword') return 'doc'
  if (ext === 'heic' || ext === 'heif' || type.includes('heic') || type.includes('heif')) return 'heic'
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext) || type.startsWith('image/')) return 'image'
  return 'unknown'
}

function bytesStartWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value)
}

function releaseCanvas(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

function toGreyscale(source: HTMLCanvasElement): HTMLCanvasElement {
  const context = source.getContext('2d')
  if (!context) return source
  const image = context.getImageData(0, 0, source.width, source.height)
  const pixels = image.data
  for (let index = 0; index < pixels.length; index += 4) {
    const grey = Math.round(pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114)
    pixels[index] = grey
    pixels[index + 1] = grey
    pixels[index + 2] = grey
  }
  context.putImageData(image, 0, 0)
  return source
}

function deskewCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const context = source.getContext('2d')
  if (!context) return source
  const { width, height } = source
  const pixels = context.getImageData(0, 0, width, height).data
  const step = width > 1800 ? 5 : 3
  const scoreAngle = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    const rows = new Array<number>(height).fill(0)
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const sampleX = Math.round(x * cos - y * sin)
        const sampleY = Math.round(x * sin + y * cos)
        if (sampleX < 0 || sampleY < 0 || sampleX >= width || sampleY >= height) continue
        const offset = (sampleY * width + sampleX) * 4
        if (pixels[offset] < 180) rows[y] += 1
      }
    }
    const mean = rows.reduce((sum, value) => sum + value, 0) / rows.length
    return rows.reduce((sum, value) => sum + (value - mean) ** 2, 0)
  }
  let bestAngle = 0
  let bestScore = scoreAngle(0)
  for (let angle = -8; angle <= 8; angle += 0.5) {
    if (angle === 0) continue
    const score = scoreAngle(angle)
    if (score > bestScore) {
      bestScore = score
      bestAngle = angle
    }
  }
  if (Math.abs(bestAngle) < 0.5) return source
  const output = document.createElement('canvas')
  output.width = width
  output.height = height
  const out = output.getContext('2d')
  if (!out) return source
  out.fillStyle = 'white'
  out.fillRect(0, 0, width, height)
  out.translate(width / 2, height / 2)
  out.rotate((-bestAngle * Math.PI) / 180)
  out.drawImage(source, -width / 2, -height / 2)
  return output
}

function fitCanvas(source: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const longest = Math.max(source.width, source.height)
  if (longest <= maxSide) return source
  const scale = maxSide / longest
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return source
  context.imageSmoothingEnabled = true
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  releaseCanvas(source)
  return canvas
}

function upscaleSmallImage(source: HTMLCanvasElement): HTMLCanvasElement {
  const targetWidth = Math.round(8.5 * SCAN_DPI)
  if (source.width >= 1800) return source
  const scale = Math.min(2.5, targetWidth / Math.max(1, source.width))
  if (scale <= 1.05) return source
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(source.width * scale)
  canvas.height = Math.round(source.height * scale)
  const context = canvas.getContext('2d')
  if (!context) return source
  context.imageSmoothingEnabled = true
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  releaseCanvas(source)
  return fitCanvas(canvas, MAX_CANVAS_SIDE)
}

async function canvasFromImage(source: Blob): Promise<HTMLCanvasElement | Blob> {
  if (typeof createImageBitmap !== 'function') return source
  const bitmap = await createImageBitmap(source)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    return source
  }
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  return deskewCanvas(toGreyscale(upscaleSmallImage(canvas)))
}

async function createOcrWorker() {
  const { createWorker } = await import('tesseract.js')
  return createWorker('eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr',
    gzip: true,
  })
}

async function ocrCanvas(
  worker: Awaited<ReturnType<typeof createOcrWorker>>,
  source: HTMLCanvasElement,
): Promise<{ text: string; words: OcrWord[] }> {
  const result = await worker.recognize(source, {}, { text: true, blocks: true })
  const words: OcrWord[] = []
  for (const block of result.data.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          words.push({ text: word.text, confidence: word.confidence, bbox: word.bbox })
        }
      }
    }
  }
  return { text: result.data.text, words }
}

function cropRectFromWords(words: OcrWord[], width: number, height: number): typeof SCORE_CROP | null {
  const normalized = words.map((word) => ({ ...word, key: word.text.toLowerCase().replace(/[^a-z0-9]/g, '') }))
  const scoreIndex = normalized.findIndex((word, index) => {
    const window = normalized.slice(Math.max(0, index - 2), index + 1).map((item) => item.key).join(' ')
    return word.key === 'score' && /credit/.test(window)
  })
  const bands = normalized.filter((word) => /^(poor|fair|good|excellent)$/.test(word.key))
  if (scoreIndex < 0 && bands.length < 2) return null
  const heading = scoreIndex >= 0 ? normalized[scoreIndex] : bands[0]
  const bandTop = bands.length > 0 ? Math.min(...bands.map((word) => word.bbox.y0)) : heading.bbox.y1 + height * 0.08
  const nearby = normalized.filter((word) => {
    const digits = word.text.replace(/\D/g, '')
    const value = Number(digits)
    const tall = word.bbox.y1 - word.bbox.y0
    return digits.length === 3 && value >= 300 && value <= 900 && word.bbox.y0 >= heading.bbox.y0 - 8 && word.bbox.y1 <= bandTop + 8 && tall >= 18
  })
  if (nearby.length > 0) {
    const target = nearby.sort((left, right) => right.bbox.y1 - right.bbox.y0 - (left.bbox.y1 - left.bbox.y0))[0]
    const padX = Math.max(8, (target.bbox.x1 - target.bbox.x0) * 0.15)
    const padY = Math.max(6, (target.bbox.y1 - target.bbox.y0) * 0.2)
    return {
      x: Math.max(0, target.bbox.x0 - padX) / width,
      y: Math.max(0, target.bbox.y0 - padY) / height,
      w: Math.min(width, target.bbox.x1 + padX) / width - Math.max(0, target.bbox.x0 - padX) / width,
      h: Math.min(height, target.bbox.y1 + padY) / height - Math.max(0, target.bbox.y0 - padY) / height,
    }
  }
  const left = Math.max(0, heading.bbox.x0 - width * 0.01)
  const top = Math.max(0, heading.bbox.y1)
  const right = Math.min(width, left + width * 0.16)
  const bottom = Math.min(height, Math.max(top + height * 0.05, bandTop - 4))
  if (right - left < 20 || bottom - top < 16) return null
  return {
    x: left / width,
    y: top / height,
    w: (right - left) / width,
    h: (bottom - top) / height,
  }
}

function prepareScoreCrop(source: HTMLCanvasElement, rect: { x: number; y: number; w: number; h: number }): HTMLCanvasElement | null {
  const sx = Math.max(0, Math.round(source.width * rect.x))
  const sy = Math.max(0, Math.round(source.height * rect.y))
  const sw = Math.max(1, Math.round(source.width * rect.w))
  const sh = Math.max(1, Math.round(source.height * rect.h))
  const targetHeight = Math.min(120, Math.max(60, sh))
  const scale = targetHeight / sh
  const pad = 30
  const crop = document.createElement('canvas')
  crop.width = Math.round(sw * scale) + pad * 2
  crop.height = targetHeight + pad * 2
  const context = crop.getContext('2d')
  if (!context) return null
  context.fillStyle = 'white'
  context.fillRect(0, 0, crop.width, crop.height)
  context.imageSmoothingEnabled = true
  context.drawImage(source, sx, sy, sw, sh, pad, pad, Math.round(sw * scale), targetHeight)
  return crop
}

async function readScoreCrop(
  worker: Awaited<ReturnType<typeof createOcrWorker>>,
  source: HTMLCanvasElement,
  words: OcrWord[],
): Promise<{ score: number; confidence: number }> {
  const anchored = cropRectFromWords(words, source.width, source.height)
  const attempts = [anchored, SCORE_CROP, SCORE_CROP_TIGHT].filter((rect): rect is typeof SCORE_CROP => Boolean(rect))
  let best = { score: 0, confidence: 0 }
  try {
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: '7' as never,
      user_defined_dpi: '300',
    })
    for (const rect of attempts) {
      const crop = prepareScoreCrop(source, rect)
      if (!crop) continue
      const result = await worker.recognize(crop, {}, { text: true, blocks: true })
      releaseCanvas(crop)
      const tokens = [...result.data.text.matchAll(/\b(\d{3})\b/g)].map((match) => Number(match[1])).filter((value) => value >= 300 && value <= 900)
      const value = tokens[0] ?? 0
      const wordConfidence = (result.data.blocks ?? [])
        .flatMap((block) => block.paragraphs ?? [])
        .flatMap((paragraph) => paragraph.lines ?? [])
        .flatMap((line) => line.words ?? [])
        .find((word) => word.text.replace(/\D/g, '') === String(value))?.confidence
      const confidence = Math.max(wordConfidence ?? 0, result.data.confidence ?? 0)
      if (value >= 300 && value <= 900 && confidence >= best.confidence) {
        best = { score: value, confidence }
      }
      if (best.confidence >= 90) break
    }
  } finally {
    await worker.setParameters({
      tessedit_char_whitelist: '',
      tessedit_pageseg_mode: '3' as never,
      user_defined_dpi: '',
    })
  }
  return best
}

async function extractPdf(
  file: File,
  onProgress?: ProgressFn,
): Promise<{ text: string; usedOcr: boolean; confirmedScore?: number; scoreConfidence?: number }> {
  const pdfjs = await import('pdfjs-dist')
  const workerSrc = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc.default
  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : ''))
      .join('')
      .trim()
    pages.push(text)
  }
  const joined = pages.join('\n').trim()
  if (joined.length >= 40) {
    return { text: joined, usedOcr: false }
  }

  const ocr = await createOcrWorker()
  const ocrPages: string[] = []
  let firstPage: HTMLCanvasElement | null = null
  let firstWords: OcrWord[] = []
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress?.(`Reading page ${pageNumber} of ${pdf.numPages}`)
      const page = await pdf.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      const wanted = SCAN_DPI / 72
      const scale = Math.min(wanted, MAX_CANVAS_SIDE / Math.max(base.width, base.height))
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      const context = canvas.getContext('2d')
      if (!context) {
        throw new Error('This browser could not draw the PDF page for local reading.')
      }
      await page.render({ canvas, canvasContext: context, viewport }).promise
      const pageCanvas = deskewCanvas(toGreyscale(canvas))
      if (pageCanvas !== canvas) releaseCanvas(canvas)
      const recognized = await ocrCanvas(ocr, pageCanvas)
      ocrPages.push(recognized.text)
      if (pageNumber === 1) {
        firstPage = pageCanvas
        firstWords = recognized.words
      } else {
        releaseCanvas(pageCanvas)
      }
    }
    onProgress?.('Reading the credit score')
    const text = ocrPages.join('\n')
    const crop = firstPage ? await readScoreCrop(ocr, firstPage, firstWords) : { score: 0, confidence: 0 }
    const { readEquifaxScoreCandidate } = await import('./underwriting/equifaxConsumerReport')
    const pageScore = readEquifaxScoreCandidate(text)
    const trusted = crop.score >= 300 && crop.score <= 900 && (crop.confidence >= 90 || crop.score === pageScore)
    return {
      text,
      usedOcr: true,
      confirmedScore: trusted ? crop.score : undefined,
      scoreConfidence: trusted ? crop.confidence : undefined,
    }
  } finally {
    releaseCanvas(firstPage)
    await ocr.terminate()
  }
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value
}

async function decodeImage(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') {
    return file
  }
  const bitmap = await createImageBitmap(file)
  bitmap.close()
  return file
}

export async function extractCreditFile(file: File, onProgress?: ProgressFn): Promise<CreditFileExtractResult> {
  const kind = classifyCreditFile(file)
  const warnings: string[] = []

  try {
    if (kind === 'json' || kind === 'text') {
      const text = await file.text()
      return { kind, text, preview: text, usedOcr: false, warnings, error: null }
    }

    if (kind === 'docx') {
      const text = await extractDocx(file)
      return { kind, text, preview: text, usedOcr: false, warnings, error: null }
    }

    if (kind === 'doc') {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const header = new TextDecoder('latin1').decode(bytes.slice(0, 5))
      if (header.startsWith('{\\rtf')) {
        const text = new TextDecoder('latin1')
          .decode(bytes)
          .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
          .replace(/\\[a-z]+-?\d* ?/g, ' ')
          .replace(/[{}]/g, ' ')
        return {
          kind,
          text,
          preview: text,
          usedOcr: false,
          warnings: ['This .doc file was RTF text, so it was read locally. Check the extracted amounts.'],
          error: null,
        }
      }
      if (bytesStartWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
        return { kind, text: '', preview: '', usedOcr: false, warnings, error: DOC_MESSAGE }
      }
      return { kind, text: '', preview: '', usedOcr: false, warnings, error: DOC_MESSAGE }
    }

    if (kind === 'pdf') {
      const extracted = await extractPdf(file, onProgress)
      return {
        kind,
        text: extracted.text,
        preview: extracted.text,
        usedOcr: extracted.usedOcr,
        confirmedScore: extracted.confirmedScore,
        scoreConfidence: extracted.scoreConfidence,
        warnings: extracted.usedOcr ? ['This PDF had little selectable text, so it was read with local OCR.'] : [],
        error: extracted.text.trim() ? null : 'No readable text was found in this PDF.',
      }
    }

    if (kind === 'image' || kind === 'heic') {
      try {
        await decodeImage(file)
      } catch {
        return {
          kind,
          text: '',
          preview: '',
          usedOcr: false,
          warnings,
          error:
            kind === 'heic'
              ? 'This browser could not open the HEIC image. Save it as PNG or JPG, then import that file.'
              : 'This image could not be opened in the browser.',
        }
      }
      onProgress?.('Reading page 1 of 1')
      const canvas = await canvasFromImage(file)
      if (!(canvas instanceof HTMLCanvasElement)) {
        const ocr = await createOcrWorker()
        try {
          const result = await ocr.recognize(canvas)
          return {
            kind,
            text: result.data.text,
            preview: result.data.text,
            usedOcr: true,
            warnings: ['This image was read with local OCR. Check amounts and rating codes before applying.'],
            error: result.data.text.trim() ? null : 'No readable text was found in this image.',
          }
        } finally {
          await ocr.terminate()
        }
      }
      const ocr = await createOcrWorker()
      try {
        const recognized = await ocrCanvas(ocr, canvas)
        onProgress?.('Reading the credit score')
        const crop = await readScoreCrop(ocr, canvas, recognized.words)
        const { readEquifaxScoreCandidate } = await import('./underwriting/equifaxConsumerReport')
        const pageScore = readEquifaxScoreCandidate(recognized.text)
        const trusted = crop.score >= 300 && crop.score <= 900 && (crop.confidence >= 90 || crop.score === pageScore)
        return {
          kind,
          text: recognized.text,
          preview: recognized.text,
          usedOcr: true,
          confirmedScore: trusted ? crop.score : undefined,
          scoreConfidence: trusted ? crop.confidence : undefined,
          warnings: ['This image was read with local OCR. Check amounts and rating codes before applying.'],
          error: recognized.text.trim() ? null : 'No readable text was found in this image.',
        }
      } finally {
        releaseCanvas(canvas)
        await ocr.terminate()
      }
    }

    return {
      kind,
      text: '',
      preview: '',
      usedOcr: false,
      warnings,
      error: 'Use a PDF, DOCX, PNG, JPG, WEBP, JSON, or TXT credit file.',
    }
  } catch (error) {
    return {
      kind,
      text: '',
      preview: '',
      usedOcr: false,
      warnings,
      error: error instanceof Error ? error.message : 'The file could not be read in this browser.',
    }
  }
}
