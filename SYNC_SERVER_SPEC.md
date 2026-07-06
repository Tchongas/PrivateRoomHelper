# Private Room Helper — Sync Server Specification

## Purpose

The **Private Room Helper** is an Electron desktop app used to create and manage "presets" for Minecraft speedrun private rooms (via mcsrranked). Presets define room configuration: seeds, time limits, gamerules, and commands to run on the server.

The sync server allows multiple app instances (e.g. a team of players) to share, push, and pull presets over a local network or the internet.

---

## Integration Points in the App

The app lives at `PrivateRoomHelper/` and integrates with the server via:

- **`renderer/components/syncClient.js`** — the fetch-based REST client
- **`renderer/components/settings.js`** — reads `syncEnabled` (bool) and `syncUrl` (string) from settings
- **`renderer/components/presetEditor.js`** — calls `syncPushPreset` on save and `syncDeletePreset` on delete

Sync is **best-effort and non-blocking** — failures are silently swallowed so they never interrupt local use.

The app stores presets locally as JSON files in a configurable folder (default: `C:\Users\<user>\mcsrranked\presets`). The sync server is an **additional mirror**, not a replacement.

---

## API Contract

All endpoints use `Content-Type: application/json`. No authentication is required (trusted LAN use).

### `GET /presets`

Returns a list of all preset names.

**Response:**
```json
{
  "presets": ["MyPreset", "SpeedrunSetup", "PracticeRoom"]
}
```

---

### `GET /presets/all`

Returns the full JSON data for every preset, keyed by name.

**Response:**
```json
{
  "MyPreset": { ...presetObject },
  "SpeedrunSetup": { ...presetObject }
}
```

---

### `GET /presets/:name`

Returns a single preset by name.

**Response:** the preset object (see schema below), or:
```json
{ "error": "Not found" }
```
with status `404`.

---

### `POST /presets/:name`

Creates or updates a preset. Body must be the full preset JSON object.

**Request body:** preset object (see schema below)

**Response:**
```json
{ "ok": true, "name": "MyPreset" }
```

Errors:
- `400` — invalid name (must match `[\w\-. ]+`) or invalid body
- `500` — storage failure

---

### `DELETE /presets/:name`

Deletes a preset by name.

**Response:**
```json
{ "ok": true }
```

Errors:
- `404` — preset not found

---

## Preset JSON Schema

This is the exact object the app sends and expects. All fields are present on write; on read the app is tolerant of missing optional fields.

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
    "command":             "/gamemode creative player1;/data merge block 100 64 -200 {\n  LootTable:\"minecraft:chests/stronghold_corridor\",\n  LootTableSeed:12345\n};",
    "roomName":            "",
    "waitingImageUrl":     "",
    "availableFakePlayer": false,
    "fakePlayerLevel":     "RANDOM",
    "manualMaxPlayers":    32,
    "completions":         0,
    "timeLimit":           0,
    "timeAttack":          0,
    "seedType": {
      "value": 31
    },
    "bastionType": {
      "value": 15
    },
    "gameMode": {
      "type": "default"
    },
    "lootData": [
      {
        "coords": "100 64 -200",
        "seed": "12345"
      }
    ]
  }
}
```

### Field Reference

| Field | Type | Description |
|-------|------|-------------|
| `author` | string | Creator name, usually empty |
| `name` | string | Preset display name, used as filename |
| `version` | number | Always `2` |
| `option.overworldSeed` | number \| null | Overworld seed override |
| `option.netherSeed` | number \| null | Nether seed override |
| `option.theEndSeed` | number \| null | The End seed override |
| `option.rngSeed` | number \| null | RNG seed override |
| `option.flag.list` | array | Gamerule flags. Default is `[{value:536887239},{value:1}]` |
| `option.command` | string | Full command string sent to the server. Multiple commands separated by `;`. Loot commands are prepended automatically. |
| `option.roomName` | string | Custom room name |
| `option.waitingImageUrl` | string | URL for the waiting screen image |
| `option.availableFakePlayer` | boolean | Whether a fake player is available |
| `option.fakePlayerLevel` | string | `"RANDOM"` or specific level |
| `option.manualMaxPlayers` | number | Max players (1–100) |
| `option.completions` | number | Number of completions |
| `option.timeLimit` | number | Time limit in seconds (0 = none) |
| `option.timeAttack` | number | Time attack in seconds (0 = none) |
| `option.seedType.value` | number | Bitmask for seed type. Default `31` |
| `option.bastionType.value` | number | Bitmask for bastion type. Default `15` |
| `option.gameMode.type` | string | Game mode type string. Default `"default"` |
| `option.lootData` | array | App-internal. List of `{coords, seed}` objects used to generate loot commands. Not used by the game directly. |

---

## Command String Format

The `option.command` field is a single string containing **one or more commands separated by `;`**. Every command must end with `;`.

**Example:**
```
/gamemode creative player1;/gamemode creative player2;/data merge block 1596 53 -1493 {
  LootTable:"minecraft:chests/stronghold_corridor",
  LootTableSeed:99999
};/say ready;
```

**Generation order** (how the app builds it):
1. Loot commands (`/data merge block ...;`) — one per loot row, prepended
2. Creative mode commands (`/gamemode creative NAME;`) — prepended to manual command
3. Manual command string — whatever the user typed in the Command field

---

## Client Module (`syncClient.js`)

```js
configureSyncClient({ enabled: true, url: 'http://192.168.1.10:3000' })
isSyncEnabled()           // → bool
syncListPresets()         // → string[]
syncGetAllPresets()       // → { [name]: presetObject }
syncGetPreset(name)       // → presetObject
syncPushPreset(name, data) // → { ok, name }
syncDeletePreset(name)    // → { ok }
syncPing()                // → bool
```

All functions are `async`. The client uses `AbortSignal.timeout(8000)` — requests time out after 8 seconds.

---

## Reference Server Implementation

A minimal working server is included at `sync-server/` in the app repo:

```
sync-server/
  server.js       ← Express server (Node.js)
  package.json    ← dependencies: express, cors
  data/           ← created automatically, stores preset .json files
  README.md
```

**To run:**
```bash
cd sync-server
npm install
npm start        # runs on http://localhost:3000
```

You can replace this with any server implementation (Python/Flask, Go, Rust, etc.) as long as it satisfies the API contract above.

---

## CORS

The server must allow CORS from all origins (`Access-Control-Allow-Origin: *`) because Electron renderer processes make fetch requests that may be treated as cross-origin.

---

## Preset Name Rules

- Must match regex: `[\w\-. ]+` (letters, digits, underscore, hyphen, dot, space)
- Used as the filename: `<name>.json`
- Case-sensitive
- URL-encoded in requests (`encodeURIComponent`)

---

## Settings Stored in App

The app persists these sync settings to `~/.private-room-helper-settings.json`:

```json
{
  "syncEnabled": false,
  "syncUrl": "http://192.168.1.10:3000"
}
```

`syncEnabled` must be `true` AND `syncUrl` must be non-empty for sync to activate.
