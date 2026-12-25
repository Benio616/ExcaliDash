/** Data that ExcaliDash windows keep in an element's `customData`. */

/** Marks a note. Never requested: the note is drawn by ExcaliDash itself. */
export const NOTE_LINK = "https://note.excalidash.invalid/";

export type NoteData = { title: string; text: string };

export type PdfPage = { fileId: string; width: number; height: number };

export type PdfData = { pages: PdfPage[]; page: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const getNoteData = (element: any): NoteData | null => {
  if (element?.type !== "embeddable" || element.link !== NOTE_LINK) return null;
  const note = element.customData?.note;
  return {
    title: typeof note?.title === "string" ? note.title : "",
    text: typeof note?.text === "string" ? note.text : "",
  };
};

const isPdfPage = (page: unknown): page is PdfPage =>
  isRecord(page) &&
  typeof page.fileId === "string" &&
  typeof page.width === "number" &&
  page.width > 0 &&
  typeof page.height === "number" &&
  page.height > 0;

export const getPdfData = (element: any): PdfData | null => {
  const pdf = element?.type === "frame" ? element.customData?.pdf : null;
  if (!isRecord(pdf) || !Array.isArray(pdf.pages)) return null;
  if (pdf.pages.length === 0 || !pdf.pages.every(isPdfPage)) return null;
  const page = Number.isInteger(pdf.page) ? (pdf.page as number) : 0;
  return {
    pages: pdf.pages,
    page: Math.min(Math.max(page, 0), pdf.pages.length - 1),
  };
};

/** Copy of an element with a new version, so that saving and sync see it. */
export const withUpdates = <T extends Record<string, any>>(
  element: T,
  updates: Record<string, unknown>,
): T => ({
  ...element,
  ...updates,
  version: (element.version ?? 0) + 1,
  versionNonce: Math.floor(Math.random() * 2 ** 31),
  updated: Date.now(),
});
