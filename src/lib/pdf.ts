import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfDocumentProxy = pdfjsLib.PDFDocumentProxy;

const docTasks = new WeakMap<PdfDocumentProxy, ReturnType<typeof pdfjsLib.getDocument>>();

export async function loadPdfDocument(buffer: ArrayBuffer): Promise<PdfDocumentProxy> {
  // Clone so pdf.js worker transfer doesn't detach the caller's buffer if reused
  const copy = buffer.slice(0);
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(copy),
    useSystemFonts: true,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    verbosity: pdfjsLib.VerbosityLevel.ERRORS,
  });
  const doc = await task.promise;
  docTasks.set(doc, task);
  return doc;
}

export async function destroyPdfDocument(doc: PdfDocumentProxy): Promise<void> {
  const task = docTasks.get(doc);
  if (task) {
    docTasks.delete(doc);
    await task.destroy();
    return;
  }
  const maybeDestroy = doc as unknown as { destroy?: () => Promise<void>; cleanup?: () => void };
  if (typeof maybeDestroy.destroy === 'function') {
    await maybeDestroy.destroy();
  } else if (typeof maybeDestroy.cleanup === 'function') {
    maybeDestroy.cleanup();
  }
}

export interface ParsedPdfMeta {
  title: string;
  author: string;
  totalPages: number;
  coverDataUrl?: string;
}

export async function parsePdfMetadataAndCover(
  buffer: ArrayBuffer,
  fallbackFilename: string
): Promise<ParsedPdfMeta> {
  const doc = await loadPdfDocument(buffer);
  let title = fallbackFilename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  let author = 'Penulis tidak diketahui';

  try {
    const meta = await doc.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (info?.Title && String(info.Title).trim()) {
      title = String(info.Title).trim();
    }
    if (info?.Author && String(info.Author).trim()) {
      author = String(info.Author).trim();
    }
  } catch {
    // Keep filename fallback
  }

  let coverDataUrl: string | undefined;
  try {
    const page = await doc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 340;
    const scale = Math.min(1.4, targetWidth / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas, background: '#ffffff' }).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
  } catch {
    coverDataUrl = undefined;
  }

  const totalPages = doc.numPages || 1;
  await destroyPdfDocument(doc).catch(() => undefined);

  return {
    title,
    author,
    totalPages,
    coverDataUrl,
  };
}

export async function extractPageText(
  doc: PdfDocumentProxy,
  pageNumber: number
): Promise<string> {
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const item of content.items) {
    if (!('str' in item)) continue;
    const text = item.str;
    const transform = item.transform as number[] | undefined;
    const y = transform ? transform[5] : null;

    if (lastY !== null && y !== null && Math.abs(lastY - y) > 4) {
      const gap = Math.abs(lastY - y);
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      if (gap > 16) {
        lines.push('');
      }
      currentLine = text;
    } else {
      const needsSpace =
        currentLine.length > 0 &&
        !currentLine.endsWith(' ') &&
        !currentLine.endsWith('-') &&
        text.length > 0 &&
        !text.startsWith(' ');
      currentLine += (needsSpace ? ' ' : '') + text;
    }

    if (y !== null) lastY = y;
    if ('hasEOL' in item && item.hasEOL && currentLine.trim()) {
      lines.push(currentLine.trim());
      currentLine = '';
      lastY = null;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  // Collapse single soft wraps into readable paragraphs while preserving blank-line breaks
  const paragraphs: string[] = [];
  let buffer = '';

  for (const line of lines) {
    if (!line) {
      if (buffer.trim()) {
        paragraphs.push(buffer.trim());
        buffer = '';
      }
      continue;
    }
    if (buffer.endsWith('-')) {
      buffer = buffer.slice(0, -1) + line;
    } else {
      buffer = buffer ? `${buffer} ${line}` : line;
    }
  }
  if (buffer.trim()) {
    paragraphs.push(buffer.trim());
  }

  return paragraphs.join('\n\n').trim();
}
