import { describe, expect, it } from "vitest";
import {
  getServiceBlockReason,
  isLocalServiceUrl,
  parseLocalServiceInput,
} from "../src/pages/editor/windows/localService";
import { drawNotes, wrapNoteText } from "../src/pages/editor/windows/drawNotes";
import { NOTE_LINK } from "../src/pages/editor/windows/windowModel";
import { shapePressure } from "../src/pages/editor/windows/penPressure";
import {
  goToPdfPage,
  refitPdfWindow,
} from "../src/pages/editor/windows/pdfScene";
import { validateEmbeddableUrl } from "../src/pages/editor/shared";

describe("local service addresses", () => {
  it.each([
    "http://192.168.1.10:8123/",
    "http://10.0.0.5/",
    "http://172.31.0.2/",
    "http://nas/",
    "http://nas.local:5000/",
    "http://localhost:3000/",
    "http://[fd12:3456::1]/",
    "https://192.168.1.10/",
  ])("accepts %s", (url) => {
    expect(isLocalServiceUrl(url)).toBe(true);
    expect(validateEmbeddableUrl(url)).toBe(true);
  });

  it.each([
    "http://example.com/",
    "http://8.8.8.8/",
    "http://172.32.0.1/",
    "http://192.168.1.10.example.com/",
    "http://user:pass@192.168.1.10/",
    "http://169.254.169.254/",
    "http://0.0.0.0/",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "http://[2001:4860:4860::8888]/",
  ])("rejects %s", (url) => {
    expect(isLocalServiceUrl(url)).toBe(false);
    expect(validateEmbeddableUrl(url)).toBe(false);
  });

  it("completes a typed address and refuses public ones", () => {
    expect(parseLocalServiceInput(" 192.168.1.10:8123 ")).toBe(
      "http://192.168.1.10:8123/",
    );
    expect(parseLocalServiceInput("nas.local/files")).toBe(
      "http://nas.local/files",
    );
    expect(parseLocalServiceInput("example.com")).toBeNull();
    expect(parseLocalServiceInput("")).toBeNull();
  });

  it("explains what the browser would block", () => {
    const service = "http://192.168.1.10:8123/";
    const at = (origin: string) => ({
      origin,
      protocol: new URL(origin).protocol,
    });
    expect(getServiceBlockReason(service, at("http://192.168.1.2:6767"))).toBe(
      null,
    );
    expect(getServiceBlockReason(service, at("https://board.example"))).toBe(
      "mixed-content",
    );
    expect(getServiceBlockReason(service, at("http://192.168.1.10:8123"))).toBe(
      "self",
    );
  });
});

describe("pen pressure", () => {
  it("keeps 0.5 for devices without pressure and never produces it", () => {
    expect(shapePressure(0.5, "firm")).toBe(0.5);
    expect(shapePressure(0.2, "off")).toBe(0.5);
    expect(shapePressure(0.5 ** (1 / 1.6), "firm")).not.toBe(0.5);
  });

  it("makes a light hand draw thicker and a heavy hand thinner", () => {
    expect(shapePressure(0.3, "soft")).toBeGreaterThan(0.3);
    expect(shapePressure(0.3, "normal")).toBe(0.3);
    expect(shapePressure(0.3, "firm")).toBeLessThan(0.3);
  });
});

describe("notes in previews and slides", () => {
  it("replaces a note with a box and its wrapped text", () => {
    const note = {
      id: "note",
      type: "embeddable",
      link: NOTE_LINK,
      x: 0,
      y: 0,
      width: 324,
      height: 280,
      customData: { note: { title: "Title", text: "Some text" } },
    };
    const [box, text, other] = drawNotes([note, stroke] as any[]);
    expect(box).toMatchObject({ type: "rectangle", link: null });
    expect(text).toMatchObject({ type: "text", text: "Title\n\nSome text" });
    expect(other).toBe(stroke);
  });

  it("wraps words, breaks long ones and stops at the last line", () => {
    const measure = (text: string) => text.length;
    expect(wrapNoteText("aa bb cc\ndddddd", 5, 9, measure)).toEqual([
      "aa bb",
      "cc",
      "ddddd",
      "d",
    ]);
    expect(wrapNoteText("a\nb\nc", 5, 2, measure)).toEqual(["a", "b"]);
  });
});

const pages = [
  { fileId: "p1", width: 100, height: 200 },
  { fileId: "p2", width: 200, height: 100 },
];
const frame = {
  id: "frame",
  type: "frame",
  x: 10,
  y: 20,
  width: 100,
  height: 200,
  version: 1,
  customData: { pdf: { pages, page: 0 } },
};
const image = {
  id: "image",
  type: "image",
  fileId: "p1",
  frameId: "frame",
  x: 10,
  y: 20,
  width: 100,
  height: 200,
  locked: true,
  opacity: 100,
  version: 1,
  customData: { pdfPageImage: true },
};
const stroke = {
  id: "stroke",
  type: "freedraw",
  frameId: "frame",
  x: 30,
  y: 40,
  width: 10,
  height: 10,
  points: [
    [0, 0],
    [10, 10],
  ],
  pressures: [0.2, 0.8],
  strokeWidth: 2,
  locked: false,
  opacity: 80,
  version: 1,
};
const outside = { ...stroke, id: "outside", frameId: null };
const scene = [image, stroke, outside, frame];
const byId = (elements: any[], id: string) =>
  elements.find((element) => element.id === id);

describe("PDF window", () => {
  it("hides drawings with their page and brings them back unchanged", () => {
    const second = goToPdfPage(scene, "frame", 1)!;
    expect(byId(second, "image")).toMatchObject({
      fileId: "p2",
      x: 10,
      y: 95,
      width: 100,
      height: 50,
    });
    expect(byId(second, "stroke")).toMatchObject({ opacity: 0, locked: true });
    expect(byId(second, "outside")).toBe(outside);

    const drawn = [...second, { ...stroke, id: "second-page" }];
    const first = goToPdfPage(drawn, "frame", 0)!;
    expect(byId(first, "stroke")).toMatchObject({
      opacity: 80,
      locked: false,
      customData: {},
    });
    expect(byId(first, "second-page").opacity).toBe(0);

    const again = goToPdfPage(first, "frame", 1)!;
    expect(byId(again, "second-page")).toMatchObject({
      opacity: 80,
      locked: false,
    });
    expect(byId(again, "stroke").opacity).toBe(0);
  });

  it("stays within the document", () => {
    expect(goToPdfPage(scene, "frame", -3)).toBeNull();
    expect(
      byId(goToPdfPage(scene, "frame", 99)!, "frame").customData.pdf.page,
    ).toBe(1);
  });

  it("scales the page and drawings, also ones the resize dropped", () => {
    const resized = [
      image,
      { ...stroke, frameId: null },
      outside,
      { ...frame, width: 50, height: 190 },
    ];
    const result = refitPdfWindow(
      resized,
      "frame",
      { x: 10, y: 20, width: 100, height: 200 },
      new Set(["image", "stroke"]),
    )!;
    expect(byId(result, "frame")).toMatchObject({ width: 50, height: 100 });
    expect(byId(result, "image")).toMatchObject({ width: 50, height: 100 });
    expect(byId(result, "stroke")).toMatchObject({
      frameId: "frame",
      x: 20,
      y: 30,
      strokeWidth: 1,
      points: [
        [0, 0],
        [5, 5],
      ],
      pressures: [0.2, 0.8],
    });
    expect(byId(result, "outside")).toBe(outside);
  });
});
