import { useEffect, useSyncExternalStore } from "react";

/**
 * Excalidraw varies the line width with `event.pressure`. This hook reshapes
 * the pressure of pen events before Excalidraw reads it, so each person can
 * match it to their hand. The setting belongs to the device, not the account.
 */
export const PEN_SENSITIVITIES = ["off", "soft", "normal", "firm"] as const;
export type PenSensitivity = (typeof PEN_SENSITIVITIES)[number];

/** Excalidraw reads exactly this value as "no pressure data". */
const NO_PRESSURE = 0.5;

const EXPONENTS: Record<Exclude<PenSensitivity, "off">, number> = {
  soft: 0.6,
  normal: 1,
  firm: 1.6,
};

export const shapePressure = (
  raw: number,
  sensitivity: PenSensitivity,
): number => {
  if (sensitivity === "off" || raw === NO_PRESSURE) return NO_PRESSURE;
  const shaped = Math.min(Math.max(raw, 0), 1) ** EXPONENTS[sensitivity];
  return shaped === NO_PRESSURE ? NO_PRESSURE + 0.001 : shaped;
};

const STORAGE_KEY = "excalidash-pen-sensitivity";
const listeners = new Set<() => void>();
let current: PenSensitivity | null = null;

const getPenSensitivity = (): PenSensitivity => {
  if (current) return current;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is blocked: use the default.
  }
  current = PEN_SENSITIVITIES.find((value) => value === stored) ?? "normal";
  return current;
};

export const setPenSensitivity = (value: PenSensitivity): void => {
  current = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // The choice still applies until reload.
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePenSensitivity = (): PenSensitivity =>
  useSyncExternalStore(subscribe, getPenSensitivity);

export const usePenPressure = (): void => {
  useEffect(() => {
    // Lifting the pen reports 0, which would end every stroke in a thin tail
    // that was never drawn. Repeat the last real value instead.
    const lastPressure = new Map<number, number>();
    const handle = (event: PointerEvent) => {
      if (event.pointerType !== "pen") return;
      let pressure: number;
      if (event.type === "pointerup" || event.type === "pointercancel") {
        pressure = lastPressure.get(event.pointerId) ?? event.pressure;
        lastPressure.delete(event.pointerId);
      } else {
        pressure = shapePressure(event.pressure, getPenSensitivity());
        if (event.buttons !== 0) lastPressure.set(event.pointerId, pressure);
      }
      Object.defineProperty(event, "pressure", {
        configurable: true,
        value: pressure,
      });
    };
    const types = [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
    ] as const;
    // Capture on window runs before every listener of Excalidraw.
    types.forEach((type) => window.addEventListener(type, handle, true));
    return () =>
      types.forEach((type) => window.removeEventListener(type, handle, true));
  }, []);
};
