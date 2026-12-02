# Flow Widgets

Public release payloads for Scriptable. These files are not standalone installers: the private installer provides FLOW_PROFILE on-device. Never publish private installers, personal settings, timetable, GPS cache or tokens.

The repository must use a public `main` branch. Upload the contents of the public archive at the root, not the ZIP itself.

## Releasing updates

Change the relevant payload, increment its first-line version marker (`// FLOW-PAYLOAD life 2.2.1` or `// FLOW-PAYLOAD school 16.4.1`), then run `python publish_versions.py` from this folder. Upload the modified JS and versions.json in the same commit. The helper recalculates SHA-256 and copies the version marker into the manifest. Add release notes in CHANGELOG.md and versions.json if desired.

The installed loader checks every 30 minutes at actual widget launches. Invalid or unavailable releases are ignored; the local last version is retained. The SHA-256 checks consistency, not publisher authenticity. Protect the GitHub account and branch; anyone able to modify this repository can change executable code on your phone. The PC Bridge is not auto-updated.
