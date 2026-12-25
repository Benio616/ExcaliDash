import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppState } from "@excalidraw/excalidraw/types";
import { viewportCoordsToSceneCoords } from "@excalidraw/excalidraw";
import { toast } from "sonner";
import { translateCurrent } from "../../../i18n";
import type { UploadedFileRefs } from "../shared";
import { approveService } from "./localService";
import {
  focusBoard,
  importPdf,
  insertNote,
  insertService,
} from "./insertWindow";
import { isPdfFile, MAX_PDF_PAGES, PdfImportError } from "./pdfRender";
import { renderWindow } from "./renderWindow";

type Params = {
  api: any;
  canEdit: boolean;
  drawingId: string | undefined;
  uploadedRefs: { current: UploadedFileRefs };
};

const getErrorMessage = (error: unknown, name: string): string => {
  const reason = error instanceof PdfImportError ? error.reason : "invalid";
  switch (reason) {
    case "password":
      return translateCurrent("windows.pdf.password", { name });
    case "too-many-pages":
      return translateCurrent("windows.pdf.tooManyPages", {
        name,
        count: MAX_PDF_PAGES,
      });
    default:
      return translateCurrent("windows.pdf.failed", { name });
  }
};

/** PDF, note and local service windows on the open board. */
export const useBoardWindows = ({
  api,
  canEdit,
  drawingId,
  uploadedRefs,
}: Params) => {
  const [isServiceDialogOpen, setIsServiceDialogOpen] = useState(false);
  const apiRef = useRef<any>(null);
  useEffect(() => {
    apiRef.current = api;
    return () => {
      apiRef.current = null;
    };
  }, [api]);

  const addPdfs = useCallback(
    async (files: File[], center?: { x: number; y: number }) => {
      const target = apiRef.current;
      if (!target || !canEdit) return;
      const isCancelled = () => apiRef.current !== target;
      for (const file of files) {
        const { name } = file;
        const toastId = toast.loading(
          translateCurrent("windows.pdf.opening", { name }),
        );
        try {
          await importPdf(file, {
            api: target,
            drawingId,
            uploadedRefs,
            center,
            isCancelled,
            onProgress: (done, total) =>
              toast.loading(
                translateCurrent("windows.pdf.progress", { name, done, total }),
                { id: toastId },
              ),
          });
          toast.dismiss(toastId);
        } catch (error) {
          if (isCancelled()) {
            toast.dismiss(toastId);
            return;
          }
          console.error("[Editor] Failed to import PDF", error);
          toast.error(getErrorMessage(error, name), { id: toastId });
        }
      }
    },
    [canEdit, drawingId, uploadedRefs],
  );

  const actions = useMemo(
    () => ({
      onAddPdf: () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/pdf,.pdf";
        input.multiple = true;
        input.onchange = () => void addPdfs(Array.from(input.files ?? []));
        input.click();
      },
      onAddNote: () => {
        if (apiRef.current) insertNote(apiRef.current);
      },
      onAddService: () => setIsServiceDialogOpen(true),
    }),
    [addPdfs],
  );

  const addService = useCallback((url: string, name: string) => {
    setIsServiceDialogOpen(false);
    if (!apiRef.current) return;
    // Typing the address is the permission for this browser.
    approveService(url);
    insertService(apiRef.current, url, name);
    focusBoard();
  }, []);

  /** Returns true when the drop was a PDF and is handled here. */
  const handlePdfDrop = useCallback(
    (event: React.DragEvent): boolean => {
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (!canEdit || !apiRef.current) return false;
      if (files.length === 0 || !files.every(isPdfFile)) return false;
      event.preventDefault();
      event.stopPropagation();
      const center = viewportCoordsToSceneCoords(
        { clientX: event.clientX, clientY: event.clientY },
        apiRef.current.getAppState(),
      );
      void addPdfs(files, center);
      return true;
    },
    [addPdfs, canEdit],
  );

  const renderEmbeddable = useCallback(
    (element: any, appState: AppState) =>
      renderWindow(element, appState, canEdit ? api : null),
    [api, canEdit],
  );

  return {
    actions,
    addService,
    closeServiceDialog: () => setIsServiceDialogOpen(false),
    handlePdfDrop,
    isServiceDialogOpen,
    renderEmbeddable,
  };
};
