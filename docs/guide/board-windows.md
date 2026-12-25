---
title: PDFs, notes and local services on a board
description: Put PDF documents, text notes and web services from your home network in windows on an ExcaliDash board, and draw with pen pressure.
---

# Windows on the board

Use **Add window** at the top right of the editor. Every window can be moved, resized and deleted like any other element, and is saved with the board.

## PDF document

Choose a file or drop it on the board. The bar under the window turns the pages. Anything you draw inside the window belongs to the page that is open: it moves and scales with the PDF and comes back when you return to that page. To select or move the window, drag its name or its border.

Pages are stored as images, up to 300 per document. Files protected by a password must be unlocked first.

## Text note

Type right away after adding a note. Later, select it and click its middle to edit, and press `Esc` to finish. The note takes the background colour chosen in the style panel. **Export image** draws only an empty box for a note; board previews and slides include its text.

## Local service

Enter an address from your home network, for example `192.168.1.10:8123` or `http://nas.local`. Public addresses are refused. Click the middle of the window to use the service.

- The page is loaded by your browser, not by the ExcaliDash server, so it works only on a device that can reach the service.
- Each browser asks once before it connects to a service on a board. Adding a service yourself counts as permission.
- If ExcaliDash is open over HTTPS, browsers block services that use plain HTTP. Open ExcaliDash over HTTP as well.
- Some services refuse to be shown inside another page (`X-Frame-Options` or `frame-ancestors`). The window then stays empty; use the button that opens the service in a new tab, or allow framing in the settings of that service.
- Signing in may not work inside the window when the service runs on a different host than ExcaliDash, because browsers hold back its cookies.

## Pen pressure

A pen with a pressure sensor changes the line width while you draw. Set **Pen pressure** in the main menu to match your hand, or turn it off. The setting is kept per device. The eraser end of a pen erases.
