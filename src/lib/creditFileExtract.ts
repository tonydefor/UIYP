export type CreditFileKind = 'json' | 'text' | 'pdf' | 'docx' | 'doc' | 'image' | 'heic' | 'unknown'

export type CreditFileExtractResult = {
  kind: CreditFileKind
  text: string
  preview: string
  usedOcr: boolean
  warnings: string[]
  error: string | null
  confirmedScore?: number
}

const DOC_MESSAGE =
  'This looks like a legacy Word .doc file. Save it as PDF or DOCX, then import that file. The original file was not read as text.'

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

function deskewCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const context = source.getContext('2d')
  if (!context) return source
  const { width, height } = source
  const pixels = context.getImageData(0, 0, width, height).data
  const scoreAngle = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    const rows = new Array<number>(height).fill(0)
    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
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
  return deskewCanvas(canvas)
}

async function ocrImage(source: Blob | HTMLCanvasElement): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr',
    gzip: true,
  })
  try {
    const result = await worker.recognize(source)
    return result.data.text
  } finally {
    await worker.terminate()
  }
}

async function readScoreCrop(source: HTMLCanvasElement): Promise<number> {
  const crop = document.createElement('canvas')
  const width = Math.max(1, Math.round(source.width * 0.42))
  const height = Math.max(1, Math.round(source.height * 0.28))
  crop.width = width * 2
  crop.height = height * 2
  const context = crop.getContext('2d')
  if (!context) return 0
  context.imageSmoothingEnabled = false
  context.drawImage(source, 0, 0, width, height, 0, 0, crop.width, crop.height)
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr',
    gzip: true,
  })
  try {
    await worker.setParameters({ tessedit_char_whitelist: '0123456789' })
    const result = await worker.recognize(crop)
    const digits = result.data.text.replace(/\D/g, '')
    const value = Number(digits.slice(0, 3))
    return digits.length >= 3 && value >= 300 && value <= 900 ? value : 0
  } finally {
    await worker.terminate()
  }
}

async function extractPdf(file: File): Promise<{ text: string; usedOcr: boolean; scoreCanvas?: HTMLCanvasElement }> {
  let scoreCanvas: HTMLCanvasElement | undefined
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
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

  const ocrPages: string[] = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('This browser could not draw the PDF page for local reading.')
    }
    await page.render({ canvas, canvasContext: context, viewport }).promise
    const pageCanvas = deskewCanvas(canvas)
    ocrPages.push(await ocrImage(pageCanvas))
    if (pageNumber === 1) scoreCanvas = pageCanvas
  }
  return { text: ocrPages.join('\n'), usedOcr: true, scoreCanvas }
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

export async function extractCreditFile(file: File): Promise<CreditFileExtractResult> {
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
      const extracted = await extractPdf(file)
      const { readEquifaxScoreCandidate } = await import('./underwriting/equifaxConsumerReport')
      const first = readEquifaxScoreCandidate(extracted.text)
      const second = extracted.scoreCanvas ? await readScoreCrop(extracted.scoreCanvas) : 0
      const confirmedScore = first >= 300 && first === second ? first : undefined
      return {
        kind,
        text: extracted.text,
        preview: extracted.text,
        usedOcr: extracted.usedOcr,
        confirmedScore,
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
      const text = await ocrImage(await canvasFromImage(file))
      return {
        kind,
        text,
        preview: text,
        usedOcr: true,
        warnings: ['This image was read with local OCR. Check amounts and rating codes before applying.'],
        error: text.trim() ? null : 'No readable text was found in this image.',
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
