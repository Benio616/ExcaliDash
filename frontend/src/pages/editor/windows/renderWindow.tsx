import type { AppState } from "@excalidraw/excalidraw/types";
import { isLocalServiceUrl } from "./localService";
import { NoteWindow } from "./NoteWindow";
import { ServiceWindow } from "./ServiceWindow";
import { getNoteData } from "./windowModel";
import "./windows.css";

/**
 * Draws notes and local services. Returns null for other embeds, which keeps
 * Excalidraw's own frame for public web pages. Pass no `api` for read-only.
 */
export const renderWindow = (element: any, appState: AppState, api: any) => {
  const active = appState.activeEmbeddable;
  const isActive =
    active?.element?.id === element.id && active?.state === "active";
  if (getNoteData(element)) {
    return <NoteWindow element={element} isActive={isActive} api={api} />;
  }
  if (isLocalServiceUrl(element.link)) {
    const name = element.customData?.service?.name;
    return (
      <ServiceWindow
        url={element.link}
        name={typeof name === "string" ? name : ""}
        canUseControls={
          appState.activeTool.type === "selection" || appState.viewModeEnabled
        }
      />
    );
  }
  return null;
};

export const renderReadOnlyWindow = (element: any, appState: AppState) =>
  renderWindow(element, appState, null);
