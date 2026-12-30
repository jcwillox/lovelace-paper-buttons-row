# Changelog

All notable changes in this fork (`mehulboricha/lovelace-paper-buttons-row`) are documented in this file.

## [v2.4.2] - 2026-12-31

### Security & CI
- Integrated Dependabot PR #1 (`vite` `6.4.4` → `6.4.6`), updated `lint-staged` to `17.7.1`, and added `pnpm.overrides` for `rollup` and `yaml` to resolve all `pnpm audit` vulnerabilities (`0` known vulnerabilities).
- Added least-privilege `permissions` blocks to `ci.yaml` and `validate.yaml`, a `pnpm audit --audit-level=high` CI check, and a `CodeQL` security scanning workflow (`codeql.yml`).
- Updated `release.yaml` to automatically delete older GitHub Releases after publishing a new release, keeping only the latest release.

## [v2.4.1] - 2026-12-16

### Changed
- Renamed HACS display name to **Paper Buttons Row (Maintained)** in `hacs.json` and `README.md` to distinguish from the unmaintained upstream entry while preserving `custom:paper-buttons-row` YAML compatibility.
- Updated `info.md`, `.github/ISSUE_TEMPLATE/*`, and `validate.yaml` (`workflow_dispatch`) for fork and HACS readiness.

## [v2.4.0] - 2026-12-15 (Fork Maintenance & HA 2026.12+ Compatibility)

### Fixed
- **Home Assistant 2026.12+ Ripple / Button Click Crash** (upstream [#245](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/245), [#247](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/247), [#248](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/248); upstream PR [#246](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/246)):
  - Guarded `this.ripple.startPress()` and `this.ripple.endPress()` in `src/action-handler.ts` for HA 2026.12+ frontends where legacy `mwc-ripple` methods are unavailable.
  - Hardened `ActionHandler` against empty `TouchList` events, listener duplication across `connectedCallback`/`disconnectedCallback`, duplicate `customElements.define`, stale `dblClickTimeout` timers, and detached child `ev.target` elements on tap/double-tap/hold dispatch.
- **Modern `hui-generic-entity-row` Slot Detection** (upstream PR [#244](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/244)):
  - Recognized `.row > slot` in `src/entity-row.ts`, eliminating false `unexpected parent node found` console errors on modern HA entity rows while preserving legacy row layouts.
- **Home Assistant 2026.4+ Entity Name Formatting** (upstream PR [#243](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/243)):
  - Resolved fallback entity names via `hass.formatEntityName(stateObj)` on HA `>= 2026.4` and wired `entityNamesChanged()` into `PaperButtonsRow.shouldUpdate()` so entity/device/area/floor renames trigger re-renders.
- **Jinja Template Re-renders & Subscription Lifecycle** (upstream PRs [#236](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/236), [#237](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/237)):
  - Triggered `this.requestUpdate("_config", null)` when WebSocket render-template results arrive so burst state updates never render one step behind.
  - Passed through empty-string template object results (`res !== undefined`), guarded `handleCase` on empty strings, made `hui-generic-entity-row` patching idempotent, assigned `_config` once after preset/template binding, and tracked template subscriptions across `setConfig`, `disconnectedCallback`, and `connectedCallback` (re-subscribing on re-attach).
- **`icon: false` Ignored on Entity Buttons** (upstream [#221](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/221)):
  - Fixed `renderIcon` in `src/main.ts` so `icon: false` suppresses `<ha-state-icon>` even when `entity` is set.
- **Cover & Lock Active/Inactive State Colors** (upstream [#160](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/160), [#201](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/201)):
  - Updated `_getStateColor` in `src/main.ts` to use `STATES_ON` (`on`, `open`, `unlocked`) and `STATES_OFF` (`off`, `closed`, `locked`) when resolving `--state-<domain>-active/inactive-color` and `--state-active-color`.
- **Dashboard Presets Not Applied Until Page Refresh** (upstream [#222](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/222), [#128](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/128)):
  - Removed stale module-level `getLovelace()` caching in `src/presets.ts` and guarded `huiRoot?.lovelace` in `src/get-lovelace.ts`.
- **Modern `data` & `perform-action` Action Configs** (upstream [#141](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/141)):
  - Added support for `data` alongside `service_data`, and `perform-action` / `perform_action` alongside `call-service` / `service` in `src/action.ts` and `src/entity.ts`.
- **Missing Entity & Template Edge Cases** (upstream [#107](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/107), [#86](https://github.com/jcwillox/lovelace-paper-buttons-row/issues/86)):
  - Guarded `computeStateText` against non-string/non-number state values and `renderTemplateObject` against null/undefined attributes.

### Dependencies & Tooling
- Updated `vite` from `6.1.6` to `6.4.4` for security (upstream PR [#223](https://github.com/jcwillox/lovelace-paper-buttons-row/pull/223)).
- Added unit test suite (`tests/paper-buttons-row.test.mjs`) and `test` script in `package.json`.
