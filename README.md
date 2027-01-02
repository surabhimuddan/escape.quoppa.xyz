# Quoppa Escape Studio

[![A clockmaker's workshop seen through a brass keyhole](public/link-preview.jpg)](https://escape.quoppa.xyz)

**[Play it at escape.quoppa.xyz](https://escape.quoppa.xyz)**

Play, build and share atmospheric 2.5D escape rooms in the browser. It ships with **The Clockmaker's Study** to start with, two long mysteries, **The House of Forty Doors** and **The Temple Under the Lake**, and the editor that can take them all apart.

```sh
npm install
npm run dev
```

Want to add a room without writing code? Open [Claude Code](https://claude.com/claude-code) in this folder with `claude` and describe it:

```text
/create-room a lighthouse where the lamp has gone out
```

It designs the puzzles, draws the art and tests that the room can be finished. [How it works](CONTRIBUTING.md#ai-room-builder-mode-claude-code).

## What you can do

- **Play.** Parallax rooms, close-ups, an inventory you can drag and combine, 360° item inspection, twelve puzzle types, two-step hints, a journal that keeps everything you were told or shown, with pages for clues and suspects in rooms that have them, a house map with numbered doors, a torch mode, a pausing timer, a shareable scorecard, settings for a still home page and for captions that leave by themselves, and the whole story to read afterwards in rooms that tell one.
- **Edit.** Switch between Play and Edit at any time. Draw hotspots on the stage, stack layers, wire conditions to actions, and preview any story state by flipping flags.
- **Generate.** The AI Level Architect copies a prompt with the full JSON schema. Paste the reply back and the studio draws placeholder art, so the room is playable at once.
- **Keep.** Edits save themselves in your browser and appear as cartridges on the home shelf. Editing a built-in room makes your own copy.
- **Share.** Export one `.zip` with `level.json`, `assets/images` and `assets/audio`. Drop it on the home screen to add it to the shelf. Nothing is uploaded.

Shortcuts while playing: arrow keys turn, `Esc` steps back, `1`–`9` hold an item, `H` opens a hint, `J` opens the journal, and `M` the map in rooms that have one.

## How it fits together

| Path | Role |
| --- | --- |
| `src/types/level.schema.ts` | The Zod schema. Every room is data that passes it, including cross-references |
| `src/engine/` | Pure rules, asset resolving, zip and JSON import, export, placeholder art |
| `src/store/` | `useGameStore` holds the level and the playthrough, `useEditorStore` holds selection and undo history, `useLibrary` holds the shelf and autosave |
| `src/player/`, `src/editor/`, `src/hub/` | The three screens |
| `public/levels/clockmakers-study/` | The flagship room. No component knows anything about it |
| `public/levels/house-of-forty-doors/`, `public/levels/temple-under-the-lake/` | Two mysteries in six chapters each, with a journal, a map and people to question. The temple has water gates, mirrors, musical stones, scares you can turn off, and three endings |
| `public/levels/pannimoonj-office/` | *The Headmaster's Office at Pannimoonj*, a Tamil parody, with a ready-made `.zip` beside it |
| `tools/pack-room.mjs` | Packs a room folder into a `.zip`: `node tools/pack-room.mjs pannimoonj-office` |
| `tools/link-preview.mjs` | Draws the picture shown when someone shares the site |
| `tools/room-renderer/` | Offline path tracer that made the rooms' art |

All coordinates are percentages of a 16:9 stage, so rooms look the same at any size.

## Adding a built-in room

The quickest way is `/create-room <your idea>` in Claude Code, which does all of this for you. By hand:

1. Make the room in the editor and choose **Export .zip**.
2. Unzip it into `public/levels/your-room-name/`, so that `level.json` sits directly in that folder.
3. Add a `CREDITS.txt` that says where the art and sound came from.
4. Run `npm test`. It checks the room is valid, has all its files, and can be finished without getting stuck.

The shelf finds the folder by itself. No code changes are needed. To submit your room to this project, see [CONTRIBUTING.md](CONTRIBUTING.md).

Taking part in Social Winter of Code? Start with [Taking part in SWoC](CONTRIBUTING.md#taking-part-in-swoc).

## Checks

```sh
npm test                    # rules, bundles, and a search proving no built-in room can get stuck
npm run build
npm run dev -- --port 5199  # then, in another terminal:
npm run test:e2e            # needs Google Chrome
```

The browser suite plays the whole room at 1920×1080 and 1280×720, does an edit, export, reload, import round trip, builds a new room from nothing, checks autosave, and fails on any console message or missing file.

## Licence and credits

The code is under the [MIT licence](LICENSE). Art and sound contributed with rooms is CC0. All third-party art and audio is CC0. The handwriting font, Domestic Manners by Dustin Norlander, keeps its own licence, [GPL v2 or later](public/fonts/domestic-manners/license.txt). See [public/credits.txt](public/credits.txt).

### The Pannimoonj room is an exception

*The Headmaster's Office at Pannimoonj* is an unofficial, non-commercial Tamil parody of a well-known wizard school. It is not made, endorsed or approved by anyone who holds rights in the original, and anything in it that belongs to them is not covered by this repository's MIT or CC0 licences. If you are a rights holder with a concern, open an issue and we will deal with it promptly.
