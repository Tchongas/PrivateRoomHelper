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

### 2. Configure

Edit the `.env` file (already created in this folder):

```env
PORT=3000           # change if 3000 is in use
AUTH_TOKEN=changeme # set a strong password — all clients must use this
```

> **Important:** Change `AUTH_TOKEN` to something secret before running on a shared network.  
> If `AUTH_TOKEN` is left empty, the server accepts all requests without a password (not recommended).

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
2. Click ⚙ Settings (top right)
3. Scroll to the **Sync Server** group
4. Toggle **Enable Sync** on
5. Enter the **Server URL**:
   - Same machine: `http://localhost:3000`
   - LAN: `http://192.168.1.X:3000` (find your IP with `ipconfig` on Windows)
   - Internet: your domain or public IP with port forwarded
6. Enter the **Server Password** — must match `AUTH_TOKEN` in the server's `.env`
7. Click **Ping** to verify the connection
8. Optionally toggle **Auto Sync** — automatically pushes changes every 30 seconds and on app close

> Each team member runs their own copy of the app, all pointing to the same server URL and using the same password. Only one machine needs to run the server.

---

## Finding Your Local IP (Windows)

```
Win + R → cmd → ipconfig
```

Look for **IPv4 Address** under your active network adapter (e.g. `192.168.1.42`).

---

## API Reference

All endpoints accept and return `application/json`.

**Authentication:** All endpoints except `GET /health` require the header:
```
Authorization: Bearer <AUTH_TOKEN>
```
Returns `401 { "error": "Unauthorized" }` if missing or wrong.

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

**Response:** `{ "ok": true, "name": "MyPreset", "_syncedAt": "<ISO timestamp>" }`

Errors: `400` for invalid name or body.

On update, the server diffs the old and new preset and records changed field names in the history entry.

---

### `DELETE /presets/:name`
Delete a preset.

**Response:** `{ "ok": true }`, or `404` if not found.

---

### `GET /health`
Quick liveness check. **No authentication required.**

**Response:** `{ "ok": true, "presets": 3, "uptime": 120 }`

---

### `GET /history`
Returns the last 200 activity events, newest first.

**Response:**
```json
{
  "history": [
    {
      "action": "updated",
      "name": "MyPreset",
      "author": "Thomas",
      "ts": "2026-07-05T22:00:00.000Z",
      "changes": ["End seed", "Command"]
    }
  ]
}
```

`changes` is only present on `updated` events and lists human-readable field names that changed.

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

- **Bearer token auth** — all requests (except `GET /health`) require `Authorization: Bearer <AUTH_TOKEN>`
- Set `AUTH_TOKEN` in `.env` to a strong, random password before sharing access
- CORS is open (`*`) — required for Electron renderer requests
- `GET /health` is always public so uptime monitors can check without credentials
- `.env` and `data/` are in `.gitignore` — never commit them

---

## Push Behaviour (App)

The app only pushes to the server in these cases:

| Trigger | Pushes? |
|---|---|
| Save button or Ctrl+S | ✅ immediately |
| Auto-save (typing) | ❌ local only, marks dirty |
| Enter key on input | ❌ local only, marks dirty |
| Every 30 seconds (if dirty) | ✅ if Auto Sync is on |
| App close | ✅ flushes all dirty presets |
| Push All button | ✅ all presets |

---

## Activity History

The server records every create/update/delete event. For updates, it diffs the old and new preset and stores a `changes` array listing what changed (e.g. `"End seed"`, `"Command"`, `"Custom loot"`).

History is persisted to `data/_history.jsonl` (one JSON object per line) so it survives server restarts. The last 200 events are kept.

`GET /history` returns the full list, newest first.
