import React, { useState } from "react";
import { ExternalLink, RotateCw, ShieldQuestion } from "lucide-react";
import { useLocale } from "../../../context/useLocale";
import {
  approveService,
  getServiceBlockReason,
  isServiceApproved,
} from "./localService";

export const ServiceWindow: React.FC<{
  url: string;
  name: string;
  /** Lets the pen draw across the header while a drawing tool is chosen. */
  canUseControls: boolean;
}> = ({ url, name, canUseControls }) => {
  const { t } = useLocale();
  const [reloads, setReloads] = useState(0);
  // Bumped after an approval, which is read from storage on render.
  const [, setApprovals] = useState(0);
  const { host } = new URL(url);
  const blockReason = getServiceBlockReason(url, window.location);
  const isApproved = isServiceApproved(url);
  const controls: React.CSSProperties = {
    pointerEvents: canUseControls ? "auto" : "none",
  };

  return (
    <div className="excalidash-window" data-testid="service-window">
      <div className="excalidash-window-header">
        <span className="excalidash-window-title" title={url}>
          {name || host}
        </span>
        <button
          type="button"
          style={controls}
          title={t("windows.service.reload")}
          aria-label={t("windows.service.reload")}
          onClick={() => setReloads((count) => count + 1)}
        >
          <RotateCw size={16} />
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={controls}
          title={t("windows.service.openTabHint")}
          aria-label={t("windows.service.openTab")}
        >
          <ExternalLink size={16} />
        </a>
      </div>
      {blockReason ? (
        <div className="excalidash-window-message">
          {t(
            blockReason === "self"
              ? "windows.service.self"
              : "windows.service.mixedContent",
          )}
        </div>
      ) : isApproved ? (
        <iframe
          key={`${url}#${reloads}`}
          src={url}
          title={name || host}
          referrerPolicy="no-referrer"
          allow="fullscreen; clipboard-write; local-network-access"
          sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads"
        />
      ) : (
        <div className="excalidash-window-message">
          <ShieldQuestion size={32} />
          <p>{t("windows.service.askConnect", { host })}</p>
          <button
            type="button"
            className="ui-button-primary px-4"
            style={controls}
            onClick={() => {
              approveService(url);
              setApprovals((count) => count + 1);
            }}
          >
            {t("windows.service.connect")}
          </button>
        </div>
      )}
    </div>
  );
};
