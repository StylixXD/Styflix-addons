# Styflix Addons

Official repository feed for **Styflix** on Android & Android TV.

## Repository URL

```
https://raw.githubusercontent.com/StylixXD/Styflix-addons/main/repo.json
```

Web page: https://stylixxd.github.io/Styflix-addons/

## Structure

- `repo.json` — Master feed listing all addons
- `addons/<slug>/manifest.json` — Addon metadata & endpoints
- `addons/<slug>/provider.js` — Optional JavaScript provider script

## Adding a new addon

1. Create a folder under `addons/<slug>/` with `manifest.json` (and optional `provider.js`).
2. Add the entry to `repo.json`.
3. Push to `main` — GitHub Pages and the raw feed update automatically.
