import React, { useEffect, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useLocale } from "../../../context/useLocale";
import { usePresenterRequest } from "../slides/presenterStore";
import { focusBoard } from "./insertWindow";
import {
  deleteElements,
  getWindowMemberIds,
  goToPdfPage,
  refitPdfWindow,
} from "./pdfScene";
import { getPdfData, withUpdates } from "./windowModel";

const TOOLBAR_HEIGHT = 40;
const TOOLBAR_GAP = 8;
/** Room for Excalidraw's own bar at the bottom of the board. */
const BOTTOM_INSET = 64;

type ToolbarState = {
  id: string;
  name: string;
  left: number;
  top: number;
  page: number;
  total: number;
};

type Snapshot = {
  box: { x: number; y: number; width: number; height: number };
  members: Set<string>;
};

const getToolbars = (elements: readonly any[], appState: any) => {
  const { scrollX, scrollY, zoom, width, height } = appState;
  const toolbars: ToolbarState[] = [];
  for (const element of elements) {
    if (element.isDeleted) continue;
    const pdf = getPdfData(element);
    if (!pdf) continue;
    const left = (element.x + scrollX) * zoom.value;
    const top = (element.y + scrollY) * zoom.value;
    const right = left + element.width * zoom.value;
    const bottom = top + element.height * zoom.value;
    if (right < 0 || bottom < 0 || left > width || top > height) continue;
    const toolbarLeft = Math.round(
      (Math.max(left, 0) + Math.min(right, width)) / 2,
    );
    const toolbarTop = Math.round(
      Math.min(bottom + TOOLBAR_GAP, height - BOTTOM_INSET - TOOLBAR_HEIGHT),
    );
    const sceneX = toolbarLeft / zoom.value - scrollX;
    const sceneY = (toolbarTop + TOOLBAR_HEIGHT / 2) / zoom.value - scrollY;
    // Notes, services and web pages are drawn above the board. One that lies
    // over the controls hides them, as it hides the PDF.
    const isCovered = elements.some(
      (other) =>
        other.type === "embeddable" &&
        !other.isDeleted &&
        sceneX >= other.x &&
        sceneX <= other.x + other.width &&
        sceneY >= other.y &&
        sceneY <= other.y + other.height,
    );
    if (isCovered) continue;
    toolbars.push({
      id: element.id,
      name: element.name ?? "",
      left: toolbarLeft,
      top: toolbarTop,
      page: pdf.page,
      total: pdf.pages.length,
    });
  }
  return toolbars;
};

/** Page controls under each PDF window, and what a PDF window needs to stay
 * in one piece when it is resized or deleted. */
export const PdfToolbars: React.FC<{
  api: ExcalidrawImperativeAPI | null;
  canEdit: boolean;
}> = ({ api, canEdit }) => {
  const { t } = useLocale();
  const { open: isPresenting } = usePresenterRequest();
  const [toolbars, setToolbars] = useState<ToolbarState[]>([]);
  const snapshotsRef = useRef(new Map<string, Snapshot>());

  useEffect(() => {
    if (!api) return;
    const snapshots = snapshotsRef.current;
    snapshots.clear();
    const resized = new Set<string>();
    const timers = new Set<number>();
    let shown = "";

    const later = (task: () => void) => {
      // Let Excalidraw finish the gesture first: it also changes which
      // elements belong to a resized frame.
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, 0);
      timers.add(timer);
    };
    const replace = (elements: any[] | null) => {
      if (!elements) return;
      api.updateScene({
        elements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    };

    const trackWindows = (elements: readonly any[], appState: any) => {
      const live = new Set<string>();
      for (const element of elements) {
        if (element.isDeleted || !getPdfData(element)) continue;
        live.add(element.id);
        const before = snapshots.get(element.id);
        if (appState.isResizing) {
          if (
            before &&
            (before.box.width !== element.width ||
              before.box.height !== element.height)
          )
            resized.add(element.id);
          continue;
        }
        if (resized.delete(element.id) && before) {
          snapshots.delete(element.id);
          later(() =>
            replace(
              refitPdfWindow(
                api.getSceneElementsIncludingDeleted(),
                element.id,
                before.box,
                before.members,
              ),
            ),
          );
          continue;
        }
        const { x, y, width, height } = element;
        snapshots.set(element.id, {
          box: { x, y, width, height },
          members: getWindowMemberIds(elements, element.id),
        });
      }
      for (const [id, { members }] of snapshots) {
        if (live.has(id)) continue;
        snapshots.delete(id);
        // Excalidraw keeps the contents of a deleted frame. For a PDF that
        // would leave a locked page and the hidden drawings of other pages.
        later(() => {
          const current = api.getSceneElementsIncludingDeleted();
          if (current.some((el) => el.id === id && !el.isDeleted)) return;
          if (current.some((el) => members.has(el.id) && !el.isDeleted))
            replace(deleteElements(current, members));
        });
      }
    };

    const update = () => {
      const appState = api.getAppState();
      if (appState.isLoading) return;
      const elements = api.getSceneElementsIncludingDeleted();
      if (canEdit) trackWindows(elements, appState);
      const next = getToolbars(elements, appState);
      const key = JSON.stringify(next);
      if (key === shown) return;
      shown = key;
      setToolbars(next);
    };
    update();
    const unsubscribe = api.onChange(update);
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [api, canEdit]);

  if (!api || isPresenting) return null;

  const goTo = (id: string, page: number) => {
    const elements = goToPdfPage(
      api.getSceneElementsIncludingDeleted(),
      id,
      page,
      // Readers turn pages only for themselves: with the version unchanged,
      // the next edit by someone else still wins.
      canEdit
        ? withUpdates
        : (element, updates) => ({ ...element, ...updates }),
    );
    if (!elements) return;
    api.updateScene({
      elements,
      appState: { selectedElementIds: {} },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    focusBoard();
  };

  const remove = (id: string) => {
    const elements = api.getSceneElementsIncludingDeleted();
    const ids = getWindowMemberIds(elements, id).add(id);
    api.updateScene({
      elements: deleteElements(elements, ids),
      appState: { selectedElementIds: {} },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    focusBoard();
  };

  return (
    <div className="excalidash-pdf-toolbars">
      {toolbars.map(({ id, name, left, top, page, total }) => (
        <div
          key={id}
          role="toolbar"
          aria-label={name}
          className="excalidash-pdf-toolbar"
          style={{ left, top }}
        >
          <button
            type="button"
            disabled={page === 0}
            title={t("windows.pdf.previous")}
            aria-label={t("windows.pdf.previous")}
            onClick={() => goTo(id, page - 1)}
          >
            <ChevronLeft size={20} />
          </button>
          <input
            // Remount to show the page that was really opened.
            key={page}
            defaultValue={page + 1}
            inputMode="numeric"
            aria-label={t("windows.pdf.page")}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            onBlur={(event) => {
              const target = Number.parseInt(event.target.value, 10);
              if (Number.isInteger(target)) goTo(id, target - 1);
              event.target.value = String(page + 1);
            }}
          />
          <span>/ {total}</span>
          <button
            type="button"
            disabled={page === total - 1}
            title={t("windows.pdf.next")}
            aria-label={t("windows.pdf.next")}
            onClick={() => goTo(id, page + 1)}
          >
            <ChevronRight size={20} />
          </button>
          {canEdit ? (
            <button
              type="button"
              title={t("windows.pdf.remove")}
              aria-label={t("windows.pdf.remove")}
              onClick={() => remove(id)}
            >
              <Trash2 size={18} />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
};
