# AniBIM V3 preview build

Use a separate GitHub branch, `anibim-v3-preview`, created from the current production `main`. Upload the changed files with their directory structure intact. Cloudflare Pages settings remain `npm run build`, output `dist`, root empty, build system v3.

The existing lightweight Web-IFC runtime, original 13 IFC models, optimized gzip generation and drawing gallery are unchanged. The full portfolio now lives at `projects.html`; `service.html#portfolio` and `service.html#drawings` retain entry points. Existing Revit F1 docs anchors are preserved.

Before merging: test desktop and mobile English/German navigation, all IFC models (including orbit, zoom, isolation and transparency), PDF navigation/zoom, installer links, assistant, WhatsApp, and documentation search/F1 links. Web-IFC curved-bar limitations remain.

## V3.1 preview

- Retains the V3 lightweight IFC engine and cache, original IFC and PDF files, document IDs and build configuration.
- Stronger orange action buttons and drawing previews contained inside the slider stage.
- Engineering imagery: actual structural hall still from the supplied AniBIM video, reinforcement model/drawing examples from STRAKON collection 1 (pages 28 and 8), and production sheet from collection 1 (page 14). The 3D and 2D reinforcement examples are not asserted to represent the same element.
- English/German HTML text pairs retained and completed for previously unpaired interface labels. The language controller now updates the URL, accessibility labels and metadata; original document content and product command names remain as supplied.
- Test both languages, drawing slider, mobile layout and viewer controls on the Cloudflare preview branch before merging. Local browser navigation is blocked by the execution environment; static checks do not establish browser rendering quality.
