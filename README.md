# Atelier Home

A desktop dashboard for Obsidian. Plan your day, capture a jot, organize bookmarks or open an EPUB without leaving your vault. The standalone community edition works without an Atelier Hub installation, account or activation key.

## Try version 1.0.1

Start in a new vault or back up your existing one. This is an initial community build. It has been exercised in a simulated Obsidian environment, with native desktop testing still pending.

1. Download **main.js**, **manifest.json** and **styles.css** from [GitHub Releases](https://github.com/ira-koze/atelier-home-releases/releases/tag/1.0.1). The automatic source archives do not contain the built plugin.
2. Place the three files directly in `.obsidian/plugins/atelier-home/` inside your test vault. Use your custom configuration folder if you changed it.
3. Reload Obsidian. In **Settings → Community plugins**, enable community plugins and switch on **Atelier Home**.
4. Open the command palette and run **Open Atelier Studio Dashboard**. Choose **Capture** to add your first item. Automatic startup is off by default. Enable the Bookmarks space in settings to display it.

Use only one edition per vault. Other editions may use the same plugin ID. To update manually, close Obsidian and replace only those three files. Preserve your settings file.

## Files and privacy

The dashboard reads vault content and metadata. Creating, editing, organizing or deleting items can change notes and attachments. Default locations include `0-planning/Tasks`, `0-planning/Jots` and `3-resources/Bookmarks`. Review folder settings before using an existing vault. This version uses a new Jots folder and entry format, and reads imported tasks from `3-resources/Integrations/Synced/Imported-Tasks.md`. Older files and settings are not automatically migrated. Test with a copy first. Plugin settings are stored in the vault configuration directory. Treat settings, calendar URLs and connection information as private when syncing or sharing.

The dashboard works locally. External images and embedded content can contact their hosts. Online features can send searches, location, book information or URLs to providers such as Open Library, Google Books, Open-Meteo and bookmark sites. Calendar feeds and server integrations contact configured endpoints. Automatic bookmark and library lookups are disabled by default.

Optional speech, camera and gesture tools may request device permissions, use system speech services, download models or runtime files, or send audio to a configured endpoint. Some advanced options require separate software such as Docker or a voice service. These services are not included. Review their configuration before enabling them.

## Build from source

Use Node.js 24 from the repository root. No package installation is needed.

```sh
node build.mjs
node --test community.test.cjs
```

The build joins the JavaScript and CSS modules in filename order and writes the three installation files to `dist/`. To report an issue, include the plugin version, Obsidian version and steps that reproduce it in a fresh vault. Omit personal notes, tokens and settings files.

## License

Copyright 2026 ira-koze. The plugin code is licensed under [GPL-3.0-only](LICENSE). The bundled voice preview is separately attributed in [NOTICE](NOTICE).
