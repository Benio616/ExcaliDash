import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { createDrawing, deleteDrawing, getDrawing } from "./helpers/api";

const buildPdf = (pageTexts: string[]): Buffer => {
  const objects: string[] = [];
  const kids = pageTexts.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pageTexts.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pageTexts.forEach((text, i) => {
    const stream = `BT /F1 36 Tf 60 700 Td (${text}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    );
    objects.push(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
};

const drawWithPen = async (
  page: Page,
  points: { x: number; y: number; force: number }[],
) => {
  const client = await page.context().newCDPSession(page);
  const send = (
    type: string,
    point: (typeof points)[number],
    buttons: number,
  ) =>
    client.send("Input.dispatchMouseEvent", {
      type: type as "mousePressed",
      x: point.x,
      y: point.y,
      button: "left",
      buttons,
      clickCount: 1,
      pointerType: "pen",
      force: point.force,
    });
  await send("mousePressed", points[0], 1);
  for (const point of points.slice(1)) {
    await send("mouseMoved", point, 1);
    await page.waitForTimeout(20);
  }
  await send("mouseReleased", { ...points[points.length - 1], force: 0 }, 0);
  await client.detach();
};

test.describe("Board windows", () => {
  let drawingId: string;
  let service: Server;
  let serviceUrl: string;

  test.beforeAll(async () => {
    service = createServer((_, response) => {
      response.setHeader("Content-Type", "text/html");
      response.end("<h1>Home service</h1><button>Lamp</button>");
    });
    await new Promise<void>((resolve) =>
      service.listen(0, "127.0.0.1", resolve),
    );
    serviceUrl = `http://127.0.0.1:${(service.address() as AddressInfo).port}/`;
  });

  test.afterAll(() => {
    service.close();
  });

  test.beforeEach(async ({ page, request }) => {
    drawingId = (await createDrawing(request, { name: "Board_windows" })).id;
    await page.goto(`/editor/${drawingId}`);
    await expect(page.locator("canvas.interactive")).toBeVisible();
  });

  test.afterEach(async ({ request }) => {
    await deleteDrawing(request, drawingId);
  });

  const add = async (page: Page, item: string) => {
    await page.getByRole("button", { name: "Add window" }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  const savedElements = async (request: any) =>
    ((await getDrawing(request, drawingId)).elements ?? []).filter(
      (element) => !element.isDeleted,
    );

  test("draws on PDF pages with pen pressure and keeps it all", async ({
    page,
    request,
  }) => {
    const chooser = page.waitForEvent("filechooser");
    await add(page, "PDF document");
    await (
      await chooser
    ).setFiles({
      name: "Manual.pdf",
      mimeType: "application/pdf",
      buffer: buildPdf(["First", "Second", "Third"]),
    });
    const toolbar = page.getByRole("toolbar", { name: "Manual" });
    await expect(toolbar).toContainText("/ 3");

    await page.keyboard.press("p");
    await drawWithPen(
      page,
      Array.from({ length: 12 }, (_, i) => ({
        x: 560 + i * 12,
        y: 400,
        force: 0.1 + i * 0.07,
      })),
    );
    await expect
      .poll(
        async () =>
          (await savedElements(request)).find(
            (element) => element.type === "freedraw",
          )?.pressures?.length ?? 0,
        { timeout: 15000 },
      )
      .toBeGreaterThan(3);
    let elements = await savedElements(request);
    const frame = elements.find((element) => element.type === "frame");
    const stroke = elements.find((element) => element.type === "freedraw");
    expect(stroke.simulatePressure).toBe(false);
    expect(stroke.frameId).toBe(frame.id);
    expect(stroke.pressures.at(-1)).toBeGreaterThan(stroke.pressures[0]);

    await toolbar.getByRole("button", { name: "Next page" }).click();
    await expect(toolbar.getByLabel("Page", { exact: true })).toHaveValue("2");
    await expect
      .poll(
        async () =>
          (await savedElements(request)).find(
            (element) => element.type === "freedraw",
          )?.opacity,
        { timeout: 15000 },
      )
      .toBe(0);

    await page.reload();
    await expect(toolbar.getByLabel("Page", { exact: true })).toHaveValue("2");
    await toolbar.getByRole("button", { name: "Previous page" }).click();
    await expect
      .poll(
        async () =>
          (await savedElements(request)).find(
            (element) => element.type === "freedraw",
          )?.opacity,
        { timeout: 15000 },
      )
      .toBe(100);
    elements = await savedElements(request);
    const files = (await getDrawing(request, drawingId)).files ?? {};
    const pages = elements.find((element) => element.type === "frame")
      .customData.pdf.pages;
    expect(pages).toHaveLength(3);
    for (const { fileId } of pages) expect(files[fileId]).toBeTruthy();

    await toolbar.getByRole("button", { name: "Remove PDF" }).click();
    await expect
      .poll(async () => (await savedElements(request)).length, {
        timeout: 15000,
      })
      .toBe(0);
  });

  test("keeps the text of a note", async ({ page, request }) => {
    await add(page, "Text note");
    await expect(page.getByLabel("Note text")).toBeFocused();
    await page.keyboard.type("Buy ink & <paper>");
    await page.getByLabel("Title").click();
    await page.keyboard.type("Shopping");
    await page.keyboard.press("Escape");
    await expect
      .poll(async () => (await savedElements(request))[0]?.customData?.note, {
        timeout: 15000,
      })
      .toEqual({ title: "Shopping", text: "Buy ink & <paper>" });
    await page.reload();
    await expect(page.getByLabel("Note text")).toHaveValue("Buy ink & <paper>");
  });

  test("shows a local service and asks in a browser that is new to it", async ({
    page,
    request,
  }) => {
    await add(page, "Local service");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Address on your network").fill("example.com");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByLabel("Address on your network").fill(serviceUrl);
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    const content = page
      .getByTestId("service-window")
      .frameLocator("iframe")
      .getByRole("heading", { name: "Home service" });
    await expect(content).toBeVisible();
    await expect
      .poll(async () => (await savedElements(request))[0]?.link, {
        timeout: 15000,
      })
      .toBe(serviceUrl);

    await page.evaluate(() =>
      localStorage.removeItem("excalidash-approved-services"),
    );
    await page.reload();
    const connect = page.getByRole("button", { name: "Connect" });
    await expect(connect).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    await connect.click();
    await expect(content).toBeVisible();
  });
});
