# AniBIM lightweight viewer rollback

The earlier Three.js / Web-IFC viewer is restored. No Xeokit, Python, IfcOpenShell or XKT preprocessing is needed. The current Cloudflare configuration (`npm run build`, output `dist`) remains valid. `npm run build` only copies and checks the website files. The viewer loads pinned CDN libraries and parses IFC in the browser, one model at a time.

Known limitation: curved reinforcement may be incomplete with the Web-IFC geometry engine. Verify actual rendering and all controls in the preview deployment before merging into main.
