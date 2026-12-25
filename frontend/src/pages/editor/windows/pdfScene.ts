import { getPdfData, withUpdates, type PdfPage } from "./windowModel";

/**
 * A PDF window is a frame that holds one locked page image plus everything
 * drawn on that page. Excalidraw adds strokes made inside a frame to it, so
 * they move with the window. On a page change the strokes of the old page are
 * hidden and locked, and the ones of the new page come back.
 */

type Box = { x: number; y: number; width: number; height: number };

type HiddenState = { opacity: number; locked: boolean };

export const fitPage = (page: PdfPage, frame: Box): Box => {
  const scale = Math.min(frame.width / page.width, frame.height / page.height);
  const width = page.width * scale;
  const height = page.height * scale;
  return {
    x: frame.x + (frame.width - width) / 2,
    y: frame.y + (frame.height - height) / 2,
    width,
    height,
  };
};

const isPageImage = (element: any): boolean =>
  element.type === "image" && element.customData?.pdfPageImage === true;

/** Ids of the live elements in a frame, labels of its shapes included. */
export const getWindowMemberIds = (
  elements: readonly any[],
  frameId: string,
): Set<string> => {
  const ids = new Set<string>();
  for (const element of elements) {
    if (!element.isDeleted && element.frameId === frameId) ids.add(element.id);
  }
  for (const element of elements) {
    if (
      !element.isDeleted &&
      element.containerId &&
      ids.has(element.containerId)
    )
      ids.add(element.id);
  }
  return ids;
};

type UpdateElement = typeof withUpdates;

export const goToPdfPage = (
  elements: readonly any[],
  frameId: string,
  requestedPage: number,
  update: UpdateElement = withUpdates,
): any[] | null => {
  const frame = elements.find(({ id }) => id === frameId);
  const pdf = getPdfData(frame);
  if (!pdf || frame.isDeleted) return null;
  const target = Math.min(Math.max(requestedPage, 0), pdf.pages.length - 1);
  if (target === pdf.page) return null;
  const members = getWindowMemberIds(elements, frameId);

  return elements.map((element) => {
    if (element.id === frameId) {
      return update(element, {
        customData: { ...element.customData, pdf: { ...pdf, page: target } },
      });
    }
    if (!members.has(element.id)) return element;
    if (isPageImage(element)) {
      const page = pdf.pages[target];
      return update(element, { ...fitPage(page, frame), fileId: page.fileId });
    }
    const hidden: HiddenState | undefined = element.customData?.pdfHidden;
    // Whatever is visible was drawn on, or moved to, the page shown now.
    const ownPage = hidden ? element.customData.pdfPage : pdf.page;
    if (ownPage === target && hidden) {
      const { pdfHidden: _, pdfPage: __, ...customData } = element.customData;
      return update(element, {
        opacity: hidden.opacity,
        locked: hidden.locked,
        customData,
      });
    }
    if (ownPage !== target && !hidden) {
      return update(element, {
        opacity: 0,
        locked: true,
        customData: {
          ...element.customData,
          pdfPage: ownPage,
          pdfHidden: { opacity: element.opacity, locked: element.locked },
        },
      });
    }
    return element;
  });
};

const scalePoint = (point: readonly number[] | null, scale: number) =>
  point ? [point[0] * scale, point[1] * scale] : point;

const scaleElement = (
  element: any,
  from: Box,
  to: Box,
  scale: number,
  frameId: string,
) =>
  withUpdates(element, {
    x: to.x + (element.x - from.x) * scale,
    y: to.y + (element.y - from.y) * scale,
    width: element.width * scale,
    height: element.height * scale,
    // Resizing a frame drops the elements that end up outside it.
    frameId: element.containerId && !element.frameId ? null : frameId,
    ...(isPageImage(element)
      ? {}
      : { strokeWidth: element.strokeWidth * scale }),
    ...(element.fontSize ? { fontSize: element.fontSize * scale } : {}),
    ...(Array.isArray(element.points)
      ? {
          points: element.points.map((point: number[]) =>
            scalePoint(point, scale),
          ),
          lastCommittedPoint: scalePoint(
            element.lastCommittedPoint ?? null,
            scale,
          ),
        }
      : {}),
  });

/**
 * After the person resized the window, scale the page and the drawings with
 * it and give the frame the proportions it had. `before` is the frame before
 * the resize and `memberIds` what it held then.
 */
export const refitPdfWindow = (
  elements: readonly any[],
  frameId: string,
  before: Box,
  memberIds: ReadonlySet<string>,
): any[] | null => {
  const frame = elements.find(({ id }) => id === frameId);
  if (!frame || frame.isDeleted || !(before.width > 0 && before.height > 0))
    return null;
  const scaleX = frame.width / before.width;
  const scaleY = frame.height / before.height;
  const scale = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const width = before.width * scale;
  const height = before.height * scale;
  // Keep the edge or corner opposite to the dragged one in place.
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  const to = {
    x: near(frame.x, before.x) ? frame.x : frame.x + frame.width - width,
    y: near(frame.y, before.y) ? frame.y : frame.y + frame.height - height,
    width,
    height,
  };
  return elements.map((element) => {
    if (element.id === frameId) return withUpdates(element, to);
    if (element.isDeleted || !memberIds.has(element.id)) return element;
    return scaleElement(element, before, to, scale, frameId);
  });
};

export const deleteElements = (
  elements: readonly any[],
  ids: ReadonlySet<string>,
): any[] =>
  elements.map((element) =>
    ids.has(element.id) && !element.isDeleted
      ? withUpdates(element, { isDeleted: true })
      : element,
  );
