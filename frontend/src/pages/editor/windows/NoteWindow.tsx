import React, { useCallback, useEffect, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { useLocale } from "../../../context/useLocale";
import { getNoteData, withUpdates, type NoteData } from "./windowModel";

const COMMIT_DELAY_MS = 400;

const saveNote = (api: any, elementId: string, note: NoteData) => {
  let updated: any = null;
  const elements = api
    .getSceneElementsIncludingDeleted()
    .map((element: any) => {
      if (element.id !== elementId || element.isDeleted) return element;
      updated = withUpdates(element, {
        customData: { ...element.customData, note },
      });
      return updated;
    });
  if (!updated) return;
  const active = api.getAppState().activeEmbeddable;
  api.updateScene({
    elements,
    // Excalidraw compares the active window by object, so hand it the new one.
    ...(active?.element?.id === elementId
      ? { appState: { activeEmbeddable: { ...active, element: updated } } }
      : {}),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

export const NoteWindow: React.FC<{
  element: any;
  isActive: boolean;
  /** Without an API the note is read-only. */
  api: any;
}> = ({ element, isActive, api }) => {
  const { t } = useLocale();
  const stored = getNoteData(element) ?? { title: "", text: "" };
  // Text typed here and not yet written to the board.
  const [draft, setDraft] = useState<NoteData | null>(null);
  const draftRef = useRef<NoteData | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const note = draft ?? stored;
  const elementId: string = element.id;

  const commit = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const pending = draftRef.current;
    if (!pending || !api) return;
    draftRef.current = null;
    saveNote(api, elementId, pending);
    setDraft(null);
  }, [api, elementId]);

  const change = (updates: Partial<NoteData>) => {
    const next = { ...note, ...updates };
    draftRef.current = next;
    setDraft(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(commit, COMMIT_DELAY_MS);
  };

  useEffect(() => {
    // Leaving the page must not lose the last words.
    window.addEventListener("pagehide", commit);
    return () => {
      window.removeEventListener("pagehide", commit);
      commit();
    };
  }, [commit]);

  useEffect(() => {
    const textarea = textRef.current;
    if (!isActive || !textarea) return;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, [isActive]);

  useEffect(() => {
    const textarea = textRef.current;
    if (!textarea) return;
    // Scroll the note, not the board. Excalidraw listens above this element.
    const stop = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
    };
    textarea.addEventListener("wheel", stop);
    return () => textarea.removeEventListener("wheel", stop);
  }, []);

  const color = element.backgroundColor;
  const readOnly = !api;
  return (
    <div
      className="excalidash-window"
      data-testid="note-window"
      style={{
        background: !color || color === "transparent" ? "#ffffff" : color,
        color: "#1e1e1e",
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !api) return;
        commit();
        (event.target as HTMLElement).blur();
        api.updateScene({ appState: { activeEmbeddable: null } });
      }}
    >
      <input
        className="excalidash-note-title"
        value={note.title}
        placeholder={t("windows.note.title")}
        aria-label={t("windows.note.title")}
        readOnly={readOnly}
        tabIndex={isActive ? 0 : -1}
        maxLength={200}
        onChange={(event) => change({ title: event.target.value })}
        onBlur={commit}
      />
      <textarea
        ref={textRef}
        className="excalidash-note-text"
        value={note.text}
        placeholder={t("windows.note.placeholder")}
        aria-label={t("windows.note.text")}
        readOnly={readOnly}
        tabIndex={isActive ? 0 : -1}
        onChange={(event) => change({ text: event.target.value })}
        onBlur={commit}
      />
    </div>
  );
};
