# Private Room Helper

Electron app for managing and syncing Minecraft speedrun private room presets.

---

## Requirements

- [Node.js](https://nodejs.org/) v18 or later
- npm (comes with Node.js)

---

## Install & Run

```bash
npm install
npm start
```

## Build a Windows `.exe`

```bash
npm run build
```

Output: `dist/PrivateRoomHelper-win32-x64/`

---

## Features

### Preset Editor
- Create, edit, and delete presets for private room settings
- Configures seeds (Overworld, Nether, End, RNG), time limits, player count, bastion/seed types, game mode, and room name
- **Command builder** — assembles the full command string automatically:
  - Gamerule feedback toggle (`/gamerule sendCommandFeedback false`)
  - Creative mode players (comma-separated, generates `/gamemode creative` per player)
  - Custom loot rows (generates `/data merge block ... LootTable:...` per row)
  - Freeform extra commands
- **Custom loot** — add multiple loot entries with coordinates, chest type (dropdown + custom), and seed

### Saving
| Action | Behaviour |
|---|---|
| **Save button** | Saves locally + pushes to server (if sync on) |
| **Ctrl+S** | Saves locally + pushes to server (if sync on) |
| **Enter** on any input | Saves locally only |
| **Auto-save** (setting) | Saves locally 600ms after typing stops |

### Sync Server
- Connect to a shared sync server over LAN or internet
- **Auto Sync** — pushes dirty presets every 30 seconds and on app close
- **Server tab** — view all presets on the server, see recent activity with change details
- Activity feed shows what changed per update (e.g. "End seed", "Command", "Custom loot")

### Settings
- Your name (shown as author on synced presets)
- Theme (dark/light), font size
- Default preset values (max players, time limit, command, gamerule)
- Sync server URL, password, and auto-sync toggle
- Auto-save toggle, confirm-on-delete toggle, preset backup count

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+S` | Save current preset (and push to server) |
| `Enter` | Save current preset (local only) |

---

## Sync Server

The app can optionally connect to a sync server so multiple users share the same preset library. See [`sync-server/README.md`](sync-server/README.md) for setup instructions.

**Quick start:**
```bash
cd sync-server
npm install
npm start
```

Then in the app: Settings → Sync Server → enter URL and password → Enable Sync.

---

## Project Structure

```
main.js                      Electron main process, IPC handlers
preload.js                   Secure bridge (contextBridge) to renderer
presets.js                   Local preset file read/write (*.rsp JSON)
settingsStorage.js           Settings persistence (~/.private-room-helper-settings.json)
index.html                   App UI markup
style.css                    All styles
renderer/
  app.js                     Renderer entry point, wires all components
  components/
    presetEditor.js          Preset form, command builder, loot rows, save/sync logic
    presetList.js            Sidebar preset list, pull/push buttons
    settings.js              Settings overlay, theme, sync config
    syncClient.js            REST client for the sync server
    serverTab.js             Server panel overlay (presets + activity feed)
sync-server/
  server.js                  Express server with auth, preset storage, history
  .env                       PORT and AUTH_TOKEN (not committed)
  data/                      Preset JSON files + _history.jsonl (not committed)
```

---

## Notes

- Preset files are stored as `.rsp` JSON in the folder configured under Settings → Storage
- Large seed integers (18-digit) are stored as strings to avoid JavaScript precision loss
- The final app binary is ~70–100 MB due to bundled Electron/Chromium
