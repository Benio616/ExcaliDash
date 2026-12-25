import React, { useEffect, useRef, useState } from "react";
import { MainMenu } from "@excalidraw/excalidraw";
import {
  AppWindow,
  FileText,
  MonitorSmartphone,
  StickyNote,
} from "lucide-react";
import { Modal } from "../../../components/Modal";
import { useLocale } from "../../../context/useLocale";
import { parseLocalServiceInput } from "./localService";
import {
  PEN_SENSITIVITIES,
  setPenSensitivity,
  usePenSensitivity,
  type PenSensitivity,
} from "./penPressure";

type WindowActions = {
  onAddPdf: () => void;
  onAddNote: () => void;
  onAddService: () => void;
};

const useWindowItems = ({
  onAddPdf,
  onAddNote,
  onAddService,
}: WindowActions) => {
  const { t } = useLocale();
  return [
    { label: t("windows.add.pdf"), Icon: FileText, onSelect: onAddPdf },
    { label: t("windows.add.note"), Icon: StickyNote, onSelect: onAddNote },
    {
      label: t("windows.add.service"),
      Icon: MonitorSmartphone,
      onSelect: onAddService,
    },
  ];
};

/** "Add window" button next to the Slides button. */
export const WindowsTrigger: React.FC<WindowActions> = (actions) => {
  const { t } = useLocale();
  const items = useWindowItems(actions);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside, true);
    return () => window.removeEventListener("pointerdown", closeOutside, true);
  }, [isOpen]);

  return (
    <div
      ref={rootRef}
      className="excalidash-windows-menu"
      onKeyDown={(event) => {
        if (event.key === "Escape") setIsOpen(false);
      }}
    >
      <button
        type="button"
        className="excalidash-windows-trigger"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title={t("windows.add")}
        onClick={() => setIsOpen((open) => !open)}
      >
        <AppWindow size={16} />
        <span>{t("windows.add")}</span>
      </button>
      {isOpen ? (
        <div role="menu" className="ui-menu excalidash-windows-list">
          {items.map(({ label, Icon, onSelect }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className="ui-menu-item"
              onClick={() => {
                setIsOpen(false);
                onSelect();
              }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

/** The same actions in the main menu, for narrow screens. */
export const WindowsMenuItems: React.FC<WindowActions> = (actions) => (
  <>
    {useWindowItems(actions).map(({ label, Icon, onSelect }) => (
      <MainMenu.Item key={label} icon={<Icon size={16} />} onSelect={onSelect}>
        {label}
      </MainMenu.Item>
    ))}
  </>
);

export const PenSensitivitySelector: React.FC = () => {
  const { t } = useLocale();
  const sensitivity = usePenSensitivity();
  return (
    <label className="excalidash-pen-setting">
      <span>{t("pen.pressure")}</span>
      <select
        value={sensitivity}
        onChange={(event) =>
          setPenSensitivity(event.target.value as PenSensitivity)
        }
      >
        {PEN_SENSITIVITIES.map((value) => (
          <option key={value} value={value}>
            {t(`pen.pressure.${value}`)}
          </option>
        ))}
      </select>
    </label>
  );
};

export const ServiceDialog: React.FC<{
  onClose: () => void;
  onAdd: (url: string, name: string) => void;
}> = ({ onClose, onAdd }) => {
  const { t } = useLocale();
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);
  return (
    <Modal
      title={t("windows.add.service")}
      icon={<MonitorSmartphone size={20} />}
      tileClassName="bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const url = parseLocalServiceInput(address);
          if (url) onAdd(url, name.trim());
          else setIsInvalid(true);
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="ui-field-label">{t("windows.service.address")}</span>
          <input
            autoFocus
            className="ui-input w-full px-3"
            value={address}
            placeholder="192.168.1.10:8123"
            aria-invalid={isInvalid}
            onChange={(event) => {
              setAddress(event.target.value);
              setIsInvalid(false);
            }}
          />
        </label>
        {isInvalid ? (
          <p role="alert" className="ui-alert-error">
            {t("windows.service.notLocal")}
          </p>
        ) : null}
        <label className="flex flex-col gap-1">
          <span className="ui-field-label">{t("windows.service.name")}</span>
          <input
            className="ui-input w-full px-3"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="ui-button-secondary px-4"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
          <button type="submit" className="ui-button-primary px-4">
            {t("windows.service.add")}
          </button>
        </div>
      </form>
    </Modal>
  );
};
