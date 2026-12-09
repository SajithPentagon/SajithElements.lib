# UI Peak component library

The components behind [uipeak.io](https://uipeak.io): plain HTML, CSS and JavaScript, with React wrappers. No dependencies.

## What is here

- `components/` every component, each in its own folder, plus the shared `tokens.css` and `liquid.js`
- `index.html` and `site.js` the library itself: the grid, and one page per component with a live preview, controls and Copy code
- `embed.js` and `embed.css` let the uipeak.io website show the library inside its own layout
- `access.js` the one place that decides who may copy code (free, premium, and later subscriptions)
- `r/` and `bin/` the files behind `npx github:uipeak/ui add <component>`

## How the website uses it

The website loads two addresses from GitHub Pages:

- `index.html?embed=grid` the component grid
- `index.html?embed=page#<component-id>` one component page

## Free and premium

Free components copy their code straight away. Premium components can be previewed and customised by anyone;
Copy code asks `access.js` first. During early access it always sends visitors to "Get early access".
When subscriptions exist, change `canCopy()` in `access.js` to check the visitor's subscription.

Premium components are published here as minified runtime files only, so the previews work.
Their readable source is not in this repository.

## Turn on GitHub Pages

Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.
