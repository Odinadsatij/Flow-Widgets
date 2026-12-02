# Flow Widgets

Public release payloads for Scriptable. These files are not standalone installers: the private installer provides FLOW_PROFILE on-device. Never publish private installers, personal settings, timetable, GPS cache or tokens.

The repository must use a public `main` branch. Upload the contents of the public archive at the root, not the ZIP itself.

## Releasing updates

Change the relevant payload, increment its first-line version marker (`// FLOW-PAYLOAD life 2.2.1` or `// FLOW-PAYLOAD school 16.4.1`), then run `python publish_versions.py` from this folder. Upload the modified JS and versions.json in the same commit. The helper recalculates SHA-256 and copies the version marker into the manifest. Add release notes in CHANGELOG.md and versions.json if desired.

The installed loader checks every 30 minutes at actual widget launches. Invalid or unavailable releases are ignored; the local last version is retained. The SHA-256 checks consistency, not publisher authenticity. Protect the GitHub account and branch; anyone able to modify this repository can change executable code on your phone. The PC Bridge is not auto-updated.


## Life Flow 5 beta (separate branch)
Open `Life_Flow_5_Installer.js`, copy its public code into a new Scriptable script and run once. Select the existing Life Flow script. It creates a separate `Life Flow 5 Beta` copy locally, redirects its updater to `life-flow-5-beta`, and isolates update and mode cache. It never uploads the local profile. Launch the new script with internet and use a separate widget. Existing task, theme, balance and PC settings are shared; do not edit the stable widget. Stable main is unaffected. Test Weather Lab inside the beta app. To stop testing, remove the beta widget/script only; do not erase shared records.
