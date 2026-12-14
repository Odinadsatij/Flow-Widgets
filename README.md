# Flow Widgets

Public release payloads for Scriptable. These files are not standalone installers: the private installer provides FLOW_PROFILE on-device. Never publish private installers, personal settings, timetable, GPS cache or tokens.

The repository must use a public `main` branch. Upload the contents of the public archive at the root, not the ZIP itself.

## Releasing updates

Change the relevant payload, increment its first-line version marker (`// FLOW-PAYLOAD life 2.2.1` or `// FLOW-PAYLOAD school 16.4.1`), then run `python publish_versions.py` from this folder. Upload the modified JS and versions.json in the same commit. The helper recalculates SHA-256 and copies the version marker into the manifest. Add release notes in CHANGELOG.md and versions.json if desired.

The installed loader checks every 30 minutes at actual widget launches. Invalid or unavailable releases are ignored; the local last version is retained. The SHA-256 checks consistency, not publisher authenticity. Protect the GitHub account and branch; anyone able to modify this repository can change executable code on your phone. The PC Bridge is not auto-updated.

## School Flow 18

Install 18.0.0 through the existing private loader first. Tap School Flow in the home widget header to open the overview. **Настройки** controls the palette, class colors, visible blocks and optional dates. Preferences are stored on the device in `school_flow_appearance.json`.

**Обновления** opens a manual School Flow check after you close the WebView with Done. You can also launch your installed script with the Scriptable query parameter `view=updates`. This path reads the public main commit ID, then retrieves the manifest and selected payload at that exact commit. An invalid or unavailable raw response triggers a second attempt using GitHub's contents API. Only a newer release explicitly selected in the update sheet can be installed.

The update center stores the verified public payload locally and its expected hash in Keychain. It validates the code before activation and rechecks the hash before running it with the existing in-memory profile. You can roll back a local override from the same sheet. A caught load or execution error falls back to the previous verified override or the private loader's version. The latter takes precedence once it catches up. The center cannot roll back changes made by the private loader or detect iOS terminating a process. Life Flow and the original updater are unchanged.

Before publishing, run `python publish_versions.py`, `node --check --input-type=module < School_Flow.js`, `node tests/diary.cjs`, `node tests/school17.cjs` and `node tests/school18.cjs`.
