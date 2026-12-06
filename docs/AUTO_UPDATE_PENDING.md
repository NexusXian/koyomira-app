# Desktop auto-update: pending work

Phase 1 (the Electron side) is implemented: `src/main/updater/`, `window.api.updater`, the Settings section, the forced-update prompt and the dot on the Settings button. This file lists what is still open, grouped by where it has to happen. Verified against both repositories on 6 Dec 2026.

## 1. App repository setup

- [ ] `electron-builder.yml`: `publish.url` is still `https://example.com/auto-updates`. The runtime feed URL comes from the backend, so this only sets what electron-builder bakes into `app-update.yml`.
- [ ] `dev-app-update.yml`: same placeholder URL.
- [ ] `package.json`: `description`, `author` and `homepage` are the create-electron defaults; they show up in the Windows installer and the macOS About panel.
- [ ] Version and tags: the version is `1.0.0` and the repository has no tags. The release flow should reject a tag that differs from the version.

## 2. Signing

- [ ] macOS: `mac.notarize` is `false` and no signing identity is configured. Squirrel.Mac refuses to install updates for unsigned apps, so macOS auto-update requires a Developer ID signature and notarization. `build/entitlements.mac.plist` already exists.
- [ ] Windows: no `win.publisherName` or Authenticode setup. Unsigned updates install, but SmartScreen warns, and electron-updater only checks the installer signature when `publisherName` is present.

## 3. GitHub Actions release pipeline

There is no workflow in `.github/workflows` yet.

- [ ] Trigger on `v*` tags and fail when the tag and `package.json` disagree.
- [ ] Build macOS arm64 and x64 in separate jobs, plus Windows x64 and Linux AppImage x64.
- [ ] Native modules: `electron-builder.yml` has `npmRebuild: false`, so each job must run `electron-builder install-app-deps` for its target architecture; otherwise an x64 macOS build packages the arm64 `better-sqlite3`.
- [ ] Upload into `stable|beta/<platform>-<arch>/` on R2, keeping the manifest names electron-builder produces: `latest.yml`, `latest-mac.yml`, `latest-linux.yml`, and `latest-linux-arm64.yml` for arm64 Linux.
- [ ] Verify uploads (SHA-512, CDN fetches of manifests and installers) before calling the backend.
- [ ] Register the release with the backend and only then mark it `published`. Never overwrite a published file.
- [ ] Secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `UPDATE_ADMIN_TOKEN`, and the signing set (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`). `MAIN_VITE_CLOUD_BASE_URL` is already committed in `.env.production`.

## 4. Backend (Phase 2)

- [ ] Module `internal/update/{handler,service,repository,model,dto}` following the existing layering, and migration `internal/migrations/000007_create_app_releases.{up,down}.sql` (golang-migrate, two files).
- [ ] `GET /api/v1/app/updates/check` without auth, taking `version`, `platform`, `arch` and `channel`. Wrap the answer in the existing `{code,data,msg}` envelope and return `has_update`, `latest_version`, `minimum_version`, `force_update`, `release_notes` and an https `update_url` ending in `/`. Return `has_update: false` when the release has no artifact for that platform and arch.
- [ ] Publish endpoints: the backend has no system-admin role (the users table has no role column and the middleware only has auth and CORS). Use a CI service token compared in constant time instead of adding an admin model.
- [ ] Keep `minimum_version` as a per-channel policy, not on each release; per release it silently resets when the next release is created without it.
- [ ] Semantic version comparison (`github.com/Masterminds/semver/v3`), skip `revoked` releases, and point beta clients at the stable feed when stable is newer.
- [ ] Rate limiting for the public endpoint; none exists today (Redis is available).
- [ ] Swagger annotations and `scripts/gen-swagger.sh`, to match the existing handlers.

## 5. Storage and domain

- [ ] R2 bucket and download host. The API is `api.koyomira.com`, so `download.koyomira.com` fits better than the `.xyz` examples in the design document.
- [ ] Directory layout `stable|beta/<platform>-<arch>/`, one manifest plus the installers per directory.
- [ ] Keep published files immutable and keep the last few stable versions installable for rollback.

## 6. Decisions

- [ ] `package.json` author, description and homepage.
- [ ] Download domain.
- [ ] Keep snap and deb targets? They cannot self-update; the client reports "unsupported" there. Either drop them or offer a manual download link.
- [ ] Staged rollout: use electron-updater's `stagingPercentage`, which keys on a locally stored GUID. The check endpoint is anonymous, so the "stable user id" from the design document does not exist.
- [x] `autoInstallOnAppQuit` stays `false`. electron-updater exposes no public way to un-arm a downloaded update, so `true` would install a pending update even after a channel switch or a revocation.

## 7. Tests (Phase 4)

- [ ] Windows end to end first, then Linux AppImage, then macOS with signing.
- [ ] Data safety: download while writing; install saves before quitting; save failure cancels the install; quit during install; migration after an update; projects still open.
- [ ] Failures: check timeout and offline; feed 404; corrupted download; disk full; revoked release; stable/beta isolation.
- [ ] Database: add a `before_migrate` backup before schema upgrades. `migrate()` is already atomic and retryable, but the first auto-backup runs 5 s after startup, i.e. after migrations have run.
- [ ] Restore and shutdown paths: backup restore restart, window close during a download, force quit.

## 8. Behaviour that is intentional today

- Packaged builds report "could not check for updates" until the backend endpoint exists; automatic checks stay silent.
- Unpackaged builds and non-AppImage Linux report "unsupported".
- Downloads cannot be cancelled; the API has no cancel action, and the button is disabled while downloading.
- When the server offers an update but the feed does not, the UI trusts the feed and shows up to date.
- Updates are announced only by the Settings dot and the forced-update prompt.
- A forced update prompts once per version per session; "later" is allowed.
- `update_url` must be https; there is no host allowlist.
