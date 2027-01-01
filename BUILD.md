# AniBIM — local BIM viewer integration / validation build

This ZIP is a **build-ready source candidate**, not a prebuilt or verified production release. The prior hosted IFClite iframe has been removed. Use the established xeokit BIM Viewer UI with locally hosted JavaScript and IFC-derived XKT geometry, converted through IfcOpenShell/OpenCASCADE. Original IFC files and drawings are unchanged. The geometry is finely tessellated; the browser does not parse native IFC solids directly. The conversion retains GUIDs and class information plus selected source attributes, not all IFC property sets.

## First build and test (Windows or Linux)

1. Install Node.js 22 LTS and Python 3.12 or 3.13. Extract the ZIP into a new folder, open a terminal there, and run:

   ```sh
   npm install
   npm run build
   npx playwright install chromium
   npm run test:viewer
   ```

2. The build downloads pinned packages, converts each of the 13 IFC models, creates a per-model geometry report, and copies the existing website into `dist/`. It stops if a reinforcing element cannot be converted or an XKT exceeds 25 MiB. Review `dist/assets/bim-data/conversion-report.json` for any other elements without triangle geometry. Raw IFC files are not copied into `dist/`. The browser test checks the loaded object IDs, visibility modes, orbit, zoom, and the embedded model selector. It does not certify geometric correctness. Inspect hooks, bends and stirrups visually against a known-good desktop viewer before approval. Also inspect the native viewer toolbar and mobile layout.
3. Preview `dist/` over HTTP, for example `python -m http.server 8080 --directory dist`, and open `http://localhost:8080/service.html#portfolio`. Don't double-click the HTML files; the viewer requires HTTP.

## Deployment (after validation and license clearance)

Cloudflare Pages: build command `npm run build`, output directory `dist`, root directory containing `package.json`. Node 22 and Python 3.12/3.13 are required in the build image. Alternatively deploy the validated `dist/` output directly. Test in a separate preview deployment first. Keep the source repo private if using a suitable commercial license; do not upload the source root as a static site. The full PDFs are retained and public viewers can retrieve the derived XKT geometry; check publication permission and confidentiality first.

## Licensing

xeokit BIM Viewer and SDK are AGPLv3 / commercial-licensed. See https://github.com/xeokit/xeokit-bim-viewer and https://xeokit.io/. Before public use, comply with the AGPL corresponding-source requirements for the viewer integration or obtain the appropriate commercial license. No commercial license is included. IfcOpenShell is LGPL; see https://ifcopenshell.org/. Font Awesome assets are subject to their respective licenses. This source candidate has not been run against the actual third-party packages because outbound package downloads were unavailable in the authoring environment. No live website has been changed.
Trigger IFC viewer preview build.
