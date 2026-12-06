# Koyomira

Visual-novel script editor. Electron + React 19 + TypeScript, built with electron-vite, pnpm. Projects are stored locally in SQLite; signed-in users can sync them and work in team workspaces through the backend configured by `MAIN_VITE_CLOUD_BASE_URL`. AI features use user-configured providers and run in the main process.

## Commands

- Verify: `pnpm typecheck && pnpm lint` (`pnpm build` also runs typecheck). There are no tests.
- `pnpm typecheck` runs two separate projects: `tsconfig.node.json` (main, preload, shared) and `tsconfig.web.json` (renderer, shared, `src/preload/*.d.ts`).
- Lint warnings are prettier issues; fix with `npx prettier --write src`.
- `react-refresh/only-export-components` is an error: a `.tsx` file may only export components. Put stores and helpers in `.ts` files (see `stores/prompt.ts`).

## Layout and wiring

- `src/main/`: Electron main process. `db/` is SQLite, `services/` is the data logic, `ipc/index.ts` registers every handler, and `settings.ts` stores settings.
- `src/main/ai/`: provider adapters, model discovery, credential vault, context builder, prompts and the unified AI Service. API keys never cross into the renderer.
- `src/preload/index.ts`: exposes `window.api` only, typed by `KoyomiraApi`. The window uses `sandbox: true` + `contextIsolation`, so the renderer has no `require`.
- `src/shared/`: imported by both processes, and only through relative paths (`../../../shared/...` from the renderer). It holds the types, the IPC channel names and the `KoyomiraApi` interface in `api.ts`, the i18n strings in `messages.ts`, and `wordCount.ts`.
- `src/renderer/src/`: React UI. State lives in zustand stores in `stores/`; `workspace.ts` is the main one. AI UI lives in `src/renderer/src/ai/`.
- Adding an IPC call means editing four places: the channel and interface in `shared/api.ts`, the bridge in `preload/index.ts`, the handler in `main/ipc/index.ts`, then the store action.
- IPC handlers must check renderer input with the helpers in `main/services/validate.ts` before it reaches SQL. AI IPC payloads use the Zod schemas in `main/ai/schemas.ts`.

## Data

- The database is `userData/koyomira.db` (better-sqlite3, WAL, `foreign_keys = ON`). On macOS dev, `userData` is `~/Library/Application Support/koyomira-app/`.
- Migrations live in the `migrations` array in `src/main/db/schema.ts`. Each entry upgrades `PRAGMA user_version` by one. Only append new entries; never edit existing ones.
- Every entity has `id` (UUID), `created_at`, `updated_at` and `version`; increment `version` on every change. Rows use snake_case, and the domain types are converted in `services/rows.ts`.
- Lines save as a whole chapter: the renderer sends the full `ScriptLineDraft[]` and `saveLines` diffs it in one transaction. The renderer debounces this by 1000 ms (`workspace.ts` `setLines`/`flush`). Call `flush()` before switching chapters or projects, or before any call that reads lines from the database.
- On window close, main asks the renderer to flush (`app:flush-request`/`app:flush-result`, 5 s timeout). Auto-snapshots run every 5 min, only for chapters marked dirty (`main/autoSnapshot.ts`).
- Settings (`theme`, `language`) are stored in `userData/settings.json`, not SQLite. Theme is applied through `nativeTheme.themeSource`, and CSS follows `prefers-color-scheme`. Sidebar widths are kept in renderer `localStorage`.

## UI conventions

- All UI text goes through `useT()` / `t()` with keys in `src/shared/messages.ts`. Add every key to `zh` (the source of the key type) and to `en`, `ja` and `ru`; `typecheck` fails if one is missing. Don't hard-code UI strings.
- `window.prompt()` throws in Electron. Use `askText()` from `stores/prompt.ts`. `window.confirm` works.
- Styling is plain CSS: design tokens (palettes, editor paper, density, light and dark) live in `src/renderer/src/assets/theme.css`, everything else in `main.css` next to it. A palette block sets the seeds and the default block derives borders, hover tints and selection from them. On macOS the window uses `vibrancy` with a transparent background (`.platform-darwin`), so frosted-glass panels need semi-transparent backgrounds.

## Native module gotcha

- `better-sqlite3` must be listed in `pnpm.onlyBuiltDependencies` in `package.json`, or pnpm skips its build. `postinstall` runs `electron-builder install-app-deps` to build it for Electron.

## Running the app for checks

- `pnpm dev` only works inside the Electron window; `localhost:5173` in a browser has no `window.api`. If 5173 is busy, Vite moves to the next port. Kill old dev servers first.
- To drive the UI headlessly, run `pnpm dev -- --remote-debugging-port=<port>` and use CDP `Runtime.evaluate`. Afterwards run `pkill -f "electron-vite dev"; pkill -f "koyomira-app/node_modules/electron"`.
