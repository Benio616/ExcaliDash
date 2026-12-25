/**
 * Web services from the home network, shown in a window on the board.
 * Only private addresses count as local, so a window can never point at a
 * public site over plain HTTP.
 */
const LOCAL_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".lan",
  ".home",
  ".home.arpa",
];

const parseIpv4 = (hostname: string): number[] | null => {
  const parts = hostname.split(".").map(Number);
  return parts.length === 4 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? parts
    : null;
};

const isLocalIpv4 = ([a, b]: number[]): boolean =>
  a === 10 ||
  a === 127 ||
  (a === 100 && b >= 64 && b <= 127) ||
  (a === 172 && b >= 16 && b <= 31) ||
  (a === 192 && b === 168);

const isLocalHostname = (rawHostname: string): boolean => {
  const hostname = rawHostname.toLowerCase();
  if (hostname.startsWith("[")) {
    const ipv6 = hostname.slice(1, -1);
    // Loopback and unique local addresses (fc00::/7).
    return ipv6 === "::1" || /^f[cd][0-9a-f]{2}:/.test(ipv6);
  }
  const ipv4 = parseIpv4(hostname);
  if (ipv4) return isLocalIpv4(ipv4);
  return (
    hostname.length > 0 &&
    (!hostname.includes(".") ||
      LOCAL_SUFFIXES.some((suffix) => hostname.endsWith(suffix)))
  );
};

export const isLocalServiceUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === "" &&
      isLocalHostname(url.hostname)
    );
  } catch {
    return false;
  }
};

/** Accepts what people type ("192.168.1.10:8123") and returns a full URL. */
export const parseLocalServiceInput = (input: string): string | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;
  return isLocalServiceUrl(candidate) ? new URL(candidate).href : null;
};

/** Why a local address cannot be shown inside the page that is open now. */
export const getServiceBlockReason = (
  serviceUrl: string,
  page: { protocol: string; origin: string },
): "mixed-content" | "self" | null => {
  const url = new URL(serviceUrl);
  // The frame may run scripts with its own origin, so never frame ourselves.
  if (url.origin === page.origin) return "self";
  const isLoopback =
    url.hostname === "127.0.0.1" ||
    url.hostname === "localhost" ||
    url.hostname === "[::1]";
  return page.protocol === "https:" && url.protocol === "http:" && !isLoopback
    ? "mixed-content"
    : null;
};

const APPROVED_KEY = "excalidash-approved-services";

const readApproved = (): string[] => {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(APPROVED_KEY) ?? "[]",
    );
    return Array.isArray(stored)
      ? stored.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
};

/**
 * A board can come from someone else, and merely loading an address can
 * trigger actions on a home device. So this browser contacts a service only
 * after the person allowed it once.
 */
export const isServiceApproved = (serviceUrl: string): boolean =>
  readApproved().includes(new URL(serviceUrl).origin);

export const approveService = (serviceUrl: string): void => {
  const origin = new URL(serviceUrl).origin;
  const approved = readApproved();
  if (approved.includes(origin)) return;
  try {
    localStorage.setItem(APPROVED_KEY, JSON.stringify([...approved, origin]));
  } catch {
    // Private mode or a full quota: the approval lasts until reload.
  }
};
