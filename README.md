# Site Time Limits

Chrome extension that puts programmable daily time limits on sets of URLs and redirects to a chosen site once a limit is exceeded.

## MVP scope

- Define rules with:
  - one or more URL patterns
  - a daily time limit (minutes)
  - days of the week the limit applies
  - a redirect destination URL
- Track time spent on matching sites
- When the limit is exceeded for today, redirect matching navigations to the rule’s destination

## Development

```bash
npm install
npm run build
```

Then in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select the `dist/` folder (not the project root)

For hot reload while coding, run `npm run dev` and keep that process running, then reload the extension. If Vite is not running, the service worker will fail to register — use `npm run build` instead.

```bash
npm run build   # production build into dist/
npm test        # unit tests
```

## Stack

- Manifest V3
- TypeScript
- Vite + `@crxjs/vite-plugin`
