# Private Room Helper — Sync Server

A lightweight Express.js REST server that lets multiple **Private Room Helper** app instances share and sync presets over a local network or the internet.

---

## Requirements

- [Node.js](https://nodejs.org/) v18 or later
- npm (comes with Node.js)

---

## Setup

### 1. Install dependencies

```bash
cd sync-server
npm install
```

### 2. Configure (optional)

Copy `.env.example` to `.env` and edit if needed:

```bash
cp .env.example .env
```

```env
PORT=3000   # change if 3000 is already in use
```

### 3. Start the server

```bash
# Production
npm start

# Development (auto-restarts on file changes)
npm run dev
```

You should see:

```
Private Room Helper sync server running on http://localhost:3000
```

The `data/` folder is created automatically on first run. Presets are stored there as individual `.json` files.

---

## Connecting the App

1. Open **Private Room Helper**
2. Click the ⚙ Settings button (top right)
3. Scroll to the **Sync Server** group
4. Toggle **Enable Sync** on
5. Enter the server URL — use your machine's local IP if sharing over LAN:
   - Same machine: `http://localhost:3000`
   - LAN: `http://192.168.1.X:3000` (find your IP with `ipconfig` on Windows)
   - Internet: your domain or public IP with port forwarded
6. Click **Ping** to verify the connection
7. Save — from now on every preset save and delete is automatically pushed to the server

> **Note:** Each team member runs their own copy of the app, all pointing to the same server URL. Only one machine needs to run the server.

---

## Finding Your Local IP (Windows)

```
Win + R → cmd → ipconfig
```

Look for **IPv4 Address** under your active network adapter (e.g. `192.168.1.42`).

---

## API Reference

All endpoints accept and return `application/json`. No authentication.

### `GET /presets`
List all preset names.

**Response:**
```json
{ "presets": ["MyPreset", "SpeedrunSetup"] }
```

---

### `GET /presets/all`
Full data for every preset at once.

**Response:**
```json
{
  "MyPreset": { ...presetObject },
  "SpeedrunSetup": { ...presetObject }
}
```

---

### `GET /presets/:name`
Get a single preset by name.

**Response:** preset object, or `404 { "error": "Not found" }`

---

### `POST /presets/:name`
Create or update a preset. Body must be the full preset JSON.

**Response:** `{ "ok": true, "name": "MyPreset" }`

Errors: `400` for invalid name or body.

---

### `DELETE /presets/:name`
Delete a preset.

**Response:** `{ "ok": true }`, or `404` if not found.

---

## Preset JSON Schema

This is the exact format the app sends and expects:

```json
{
  "author": "",
  "name": "MyPreset",
  "version": 2,
  "option": {
    "overworldSeed":       null,
    "netherSeed":          null,
    "theEndSeed":          null,
    "rngSeed":             null,
    "flag": {
      "list": [
        { "value": 536887239 },
        { "value": 1 }
      ]
    },
    "command": "/gamemode creative player1;/data merge block 1596 53 -1493 {\n  LootTable:\"minecraft:chests/stronghold_corridor\",\n  LootTableSeed:12345\n};",
    "roomName":            "",
    "waitingImageUrl":     "",
    "availableFakePlayer": false,
    "fakePlayerLevel":     "RANDOM",
    "manualMaxPlayers":    32,
    "completions":         0,
    "timeLimit":           0,
    "timeAttack":          0,
    "seedType":    { "value": 31 },
    "bastionType": { "value": 15 },
    "gameMode":    { "type": "default" },
    "lootData": [
      { "coords": "1596 53 -1493", "seed": "12345" }
    ]
  }
}
```

### Key Fields

| Field | Type | Notes |
|-------|------|-------|
| `name` | string | Preset name. Used as filename (`name.json`). |
| `version` | number | Always `2`. |
| `option.command` | string | Commands separated by `;`. Every command ends with `;`. |
| `option.flag.list` | array | Gamerule flags. Default `[{value:536887239},{value:1}]`. |
| `option.timeLimit` | number | Seconds. `0` = no limit. |
| `option.timeAttack` | number | Seconds. `0` = disabled. |
| `option.manualMaxPlayers` | number | 1–100. |
| `option.seedType.value` | number | Bitmask. Default `31`. |
| `option.bastionType.value` | number | Bitmask. Default `15`. |
| `option.lootData` | array | App-internal. `{coords, seed}` per loot entry. Not sent to game. |

### Command String Format

Multiple commands in one string, each ending with `;`:

```
/gamemode creative player1;/gamemode creative player2;/data merge block 100 64 -200 {
  LootTable:"minecraft:chests/stronghold_corridor",
  LootTableSeed:99999
};
```

The app builds this automatically:
1. Loot commands (`/data merge block ...;`) — one per loot row
2. Creative mode commands (`/gamemode creative NAME;`)
3. Manual command from the Command field

---

## Preset Name Rules

- Allowed characters: letters, digits, `_`, `-`, `.`, space
- Case-sensitive
- URL-encoded in requests

---

## Data Storage

Presets are plain JSON files in `sync-server/data/`:

```
sync-server/
  data/
    MyPreset.json
    SpeedrunSetup.json
```

You can back them up, copy them, or seed the server by dropping `.json` files in there directly.

---

## Security

- No authentication — intended for **trusted LAN use only**
- CORS is open (`*`) — required for Electron renderer requests
- Do not expose to the public internet without adding authentication
