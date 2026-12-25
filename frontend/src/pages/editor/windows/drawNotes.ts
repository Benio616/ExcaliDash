import { getNoteData } from "./windowModel";

/**
 * Notes live in the page above the canvas, so Excalidraw exports only an
 * empty box for them. Previews and slides use these plain shapes instead.
 */
const FONT_SIZE = 15;
const LINE_HEIGHT = 1.25;
const PADDING = 12;
/** Excalidraw's id for Helvetica, which needs no font file. */
const FONT_FAMILY = 2;

type Measure = (text: string) => number;

const createMeasure = (): Measure => {
  const context =
    typeof document === "undefined"
      ? null
      : document.createElement("canvas").getContext("2d");
  if (!context) return (text) => text.length * FONT_SIZE * 0.55;
  context.font = `${FONT_SIZE}px Helvetica, Arial, sans-serif`;
  return (text) => context.measureText(text).width;
};

export const wrapNoteText = (
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: Measure,
): string[] => {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const token of paragraph.split(/(?<=\s)/)) {
      if (measure(line + token.trimEnd()) <= maxWidth) {
        line += token;
        continue;
      }
      if (line) lines.push(line.trimEnd());
      line = "";
      // A single word wider than the note breaks anywhere.
      for (const char of token) {
        if (line && measure(line + char) > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
      if (lines.length >= maxLines) return lines.slice(0, maxLines);
    }
    lines.push(line.trimEnd());
    if (lines.length >= maxLines) return lines.slice(0, maxLines);
  }
  return lines;
};

export const drawNotes = <T extends { type: string }>(
  elements: readonly T[],
): T[] => {
  let measure: Measure | null = null;
  return elements.flatMap((element: any) => {
    const note = getNoteData(element);
    if (!note || element.isDeleted) return [element];
    const box = { ...element, type: "rectangle", link: null };
    const text = [note.title, note.text].filter(Boolean).join("\n\n");
    const maxLines = Math.floor(
      (element.height - 2 * PADDING) / (FONT_SIZE * LINE_HEIGHT),
    );
    const maxWidth = element.width - 2 * PADDING;
    if (!text || maxLines < 1 || maxWidth < FONT_SIZE) return [box];
    measure ??= createMeasure();
    const lines = wrapNoteText(text, maxWidth, maxLines, measure);
    const content = lines.join("\n");
    return [
      box,
      {
        ...element,
        id: `${element.id}-text`,
        type: "text",
        link: null,
        boundElements: null,
        containerId: null,
        x: element.x + PADDING,
        y: element.y + PADDING,
        width: maxWidth,
        height: lines.length * FONT_SIZE * LINE_HEIGHT,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fontSize: FONT_SIZE,
        fontFamily: FONT_FAMILY,
        lineHeight: LINE_HEIGHT,
        textAlign: "left",
        verticalAlign: "top",
        autoResize: false,
        text: content,
        originalText: content,
      },
    ];
  }) as T[];
};
