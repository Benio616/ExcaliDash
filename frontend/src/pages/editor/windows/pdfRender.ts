import type { PDFDocumentProxy } from "pdfjs-dist";

/** Longest side of a page image: sharp when zoomed in, still a small file. */
const MAX_PAGE_PIXELS = 2400;
const MAX_SCALE = 3;
export const MAX_PDF_PAGES = 300;

export class PdfImportError extends Error {
  reason: "password" | "too-many-pages" | "invalid";
  constructor(reason: PdfImportError["reason"]) {
    super(`PDF import failed: ${reason}`);
    this.name = "PdfImportError";
    this.reason = reason;
  }
}

export const isPdfFile = (file: File): boolean =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export type RenderedPage = { blob: Blob; width: number; height: number };

const loadPdfJs = async () => {
  const [pdfjs, { default: PdfWorker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker"),
  ]);
  return { pdfjs, createWorker: () => new PdfWorker() };
};

const encodePage = async (canvas: HTMLCanvasElement): Promise<Blob> => {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new PdfImportError("invalid");
  return blob;
};

const renderPage = async (
  document: PDFDocumentProxy,
  pageNumber: number,
): Promise<RenderedPage> => {
  const page = await document.getPage(pageNumber);
  try {
    const { width, height } = page.getViewport({ scale: 1 });
    const scale = Math.min(
      MAX_SCALE,
      MAX_PAGE_PIXELS / Math.max(width, height),
    );
    const viewport = page.getViewport({ scale });
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    // "print" timing does not wait for animation frames, so an import goes on
    // while the tab is in the background.
    await page.render({ canvas, viewport, intent: "print" }).promise;
    const blob = await encodePage(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return { blob, width, height };
  } finally {
    page.cleanup();
  }
};

/** Renders a PDF page by page. Nothing leaves the browser in this step. */
export const renderPdf = async (
  file: File,
  onPage: (page: RenderedPage, index: number, total: number) => Promise<void>,
): Promise<void> => {
  const data = new Uint8Array(await file.arrayBuffer());
  const { pdfjs, createWorker } = await loadPdfJs();
  const port = createWorker();
  const worker = pdfjs.PDFWorker.create({ port });
  const assets = new URL("/pdfjs/", window.location.href).href;
  const task = pdfjs.getDocument({
    data,
    worker,
    cMapUrl: `${assets}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
    iccUrl: `${assets}iccs/`,
  });
  try {
    const document = await task.promise.catch((error: unknown) => {
      throw new PdfImportError(
        (error as Error)?.name === "PasswordException" ? "password" : "invalid",
      );
    });
    const total = document.numPages;
    if (total > MAX_PDF_PAGES) throw new PdfImportError("too-many-pages");
    for (let index = 0; index < total; index++) {
      await onPage(await renderPage(document, index + 1), index, total);
    }
  } finally {
    await task.destroy().catch(() => undefined);
    worker.destroy();
    port.terminate();
  }
};
