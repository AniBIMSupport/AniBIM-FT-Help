# AniBIM V3 preview build

Use a separate GitHub branch, `anibim-v3-preview`, created from the current production `main`. Upload the changed files with their directory structure intact. Cloudflare Pages settings remain `npm run build`, output `dist`, root empty, build system v3.

The existing lightweight Web-IFC runtime, original 13 IFC models, optimized gzip generation and drawing gallery are unchanged. The full portfolio now lives at `projects.html`; `service.html#portfolio` and `service.html#drawings` retain entry points. Existing Revit F1 docs anchors are preserved.

Before merging: test desktop and mobile English/German navigation, all IFC models (including orbit, zoom, isolation and transparency), PDF navigation/zoom, installer links, assistant, WhatsApp, and documentation search/F1 links. Web-IFC curved-bar limitations remain.
