import { CaptureUpdateAction, restoreElements } from "@excalidraw/excalidraw";
import { uploadDrawingFile } from "../../../api";
import { blobToDataUrl } from "../../../utils/dataUrls";
import { createDroppedId } from "../droppedImages";
import type { UploadedFileRefs } from "../shared";
import { fitPage } from "./pdfScene";
import { renderPdf } from "./pdfRender";
import { NOTE_LINK, type PdfPage } from "./windowModel";

type Point = { x: number; y: number };

const NOTE_COLOR = "#fff3bf";

/** The middle of the visible part of the board, in scene coordinates. */
const getViewCenter = (api: any): Point => {
  const { width, height, scrollX, scrollY, zoom } = api.getAppState();
  return {
    x: width / 2 / zoom.value - scrollX,
    y: height / 2 / zoom.value - scrollY,
  };
};

/** Excalidraw's shortcuts work only while the focus is on the board. */
export const focusBoard = (): void =>
  document
    .querySelector<HTMLElement>(".excalidraw-container")
    ?.focus({ preventScroll: true });

const addElements = (api: any, drafts: any[], appState: object) => {
  const added = restoreElements(drafts, null);
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...added],
    appState,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return added;
};

const insertEmbeddable = (
  api: any,
  size: { width: number; height: number },
  fields: Record<string, unknown>,
) => {
  const center = getViewCenter(api);
  const id = createDroppedId();
  const [element] = addElements(
    api,
    [
      {
        type: "embeddable",
        id,
        x: center.x - size.width / 2,
        y: center.y - size.height / 2,
        ...size,
        strokeWidth: 1,
        strokeColor: "#1e1e1e",
        roundness: null,
        roughness: 0,
        fillStyle: "solid",
        backgroundColor: "#ffffff",
        ...fields,
      },
    ],
    { selectedElementIds: { [id]: true } },
  );
  return element;
};

export const insertNote = (api: any): void => {
  const element = insertEmbeddable(
    api,
    { width: 320, height: 280 },
    {
      link: NOTE_LINK,
      backgroundColor: NOTE_COLOR,
      customData: { note: { title: "", text: "" } },
    },
  );
  // Open it for typing right away.
  api.updateScene({
    appState: { activeEmbeddable: { element, state: "active" } },
    captureUpdate: CaptureUpdateAction.NEVER,
  });
};

export const insertService = (api: any, url: string, name: string): void => {
  insertEmbeddable(
    api,
    { width: 960, height: 640 },
    { link: url, customData: { service: { name } } },
  );
};

type ImportPdfOptions = {
  api: any;
  drawingId: string | undefined;
  uploadedRefs: { current: UploadedFileRefs };
  /** Where to put the middle of the window; the view's middle by default. */
  center?: Point;
  onProgress: (done: number, total: number) => void;
  isCancelled: () => boolean;
};

export const importPdf = async (
  file: File,
  {
    api,
    drawingId,
    uploadedRefs,
    center,
    onProgress,
    isCancelled,
  }: ImportPdfOptions,
): Promise<void> => {
  const pages: PdfPage[] = [];
  const files: any[] = [];
  await renderPdf(file, async ({ blob, width, height }, index, total) => {
    if (isCancelled()) throw new DOMException("Drawing closed", "AbortError");
    const fileId = `pdf-${createDroppedId()}`;
    pages.push({ fileId, width, height });
    files.push({
      id: fileId,
      mimeType: blob.type,
      dataURL: await blobToDataUrl(blob),
      created: Date.now(),
    });
    // Store each page first, so that saving the board sends short references
    // instead of the whole document. If this fails, the pages stay inline and
    // the editor's own upload retries them.
    if (drawingId) {
      const stored = await uploadDrawingFile(
        drawingId,
        fileId,
        blob,
        blob.type,
      ).catch(() => null);
      if (stored && !isCancelled()) uploadedRefs.current[fileId] = stored.url;
    }
    onProgress(index + 1, total);
  });
  if (isCancelled()) throw new DOMException("Drawing closed", "AbortError");

  const { height: viewHeight, width: viewWidth, zoom } = api.getAppState();
  const [first] = pages;
  const scale = Math.min(
    (viewHeight * 0.66) / zoom.value / first.height,
    (viewWidth * 0.8) / zoom.value / first.width,
  );
  const middle = center ?? getViewCenter(api);
  const frame = {
    x: middle.x - (first.width * scale) / 2,
    y: middle.y - (first.height * scale) / 2,
    width: first.width * scale,
    height: first.height * scale,
  };
  const frameId = createDroppedId();
  api.addFiles(files);
  addElements(
    api,
    [
      {
        type: "image",
        id: createDroppedId(),
        ...fitPage(first, frame),
        fileId: first.fileId,
        status: "saved",
        scale: [1, 1],
        frameId,
        // The pen and the eraser must not move or remove the page.
        locked: true,
        customData: { pdfPageImage: true },
      },
      {
        type: "frame",
        id: frameId,
        ...frame,
        name: file.name.replace(/\.pdf$/i, ""),
        customData: { pdf: { pages, page: 0 } },
      },
    ],
    { selectedElementIds: {} },
  );
  focusBoard();
};
