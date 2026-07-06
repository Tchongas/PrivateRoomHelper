# Private Room Helper

Lightweight Electron app with a native-style tabbed GUI.

## Run

1. Install [Node.js](https://nodejs.org/).
2. Open the project folder in a terminal.
3. `npm install`
4. `npm start`

## Build an `.exe`

```bash
npm run build
```

This creates `dist/PrivateRoomHelper-win32-x64/` containing the executable.

## Structure

- `main.js` — Electron main process, IPC handlers, menu.
- `config.js` — JSON config store in the user's data directory.
- `preload.js` — secure bridge between main and renderer.
- `index.html` / `style.css` — UI markup and compact styles.
- `renderer/app.js` — renderer entry point.
- `renderer/components/` — modular UI components (`tabs`, `files`, `actions`, `settings`).

## Add a feature

1. Add the control in `index.html` inside the right tab panel.
2. Create or update a component in `renderer/components/` (or import it in `renderer/app.js`).
3. Add the IPC handler in `main.js` and the backing logic in `config.js` or a new module.

## Note

The project source is tiny. The final app size is mostly Electron/Chromium (~70-100 MB).
