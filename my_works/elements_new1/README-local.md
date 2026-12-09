# Elements New 1

17 interface components saved from UI Peak (https://uipeak.io, library at https://uipeak.github.io/ui/),
by Harshil Acharya, MIT License (see `LICENSE`). Open `index.html`: it is the listing page, and each
card opens that component's live page with its settings and Copy code.

Saved: the free components only. The ten marked Pro on the site (Web Loader, Magnetic Smear, Fire Cursor,
Glass Tab Bar, Smart Field, Carousel, Dialog, Toast, Wave Preloader, Liquid Carousel) are not included.
`components/smart-field/` holds only the two files the free Password Field is built on, and
`components/magnetic-smear/` only the three photos the Liquid Gallery demo borrows.

Local changes from the original:
- `index.html`: own title and header, link back to the main gallery, credit line, scripts swapped for `bundle.js`.
- `site.js`: Pro components removed from the list; `index.html`: their stylesheets removed.
- `copies.js`: the remote copy counter is switched off (no network calls).
- `local-files.js`: the Liquid Gallery's three photos as data URLs. From file:// browsers block WebGL from
  reading picture files, so `components/liquid-gallery/liquid-gallery.js` reads these packed copies instead.

## Opening from disk
Browsers will not load ES modules from file://, so `bundle.js` holds `embed.js`, `site.js`, `layout.js`
and everything they import as one classic script. After editing any `.js` file, rebuild it from this folder:

    node tools/bundle.cjs "<path to typescript/lib/typescript.js>" . bundle.js embed.js site.js layout.js

(VS Code ships TypeScript under `resources/app/extensions/node_modules/typescript/lib/typescript.js`.)

`tools/crawl.mjs` is the script that downloaded the library, kept for refreshing it later.
