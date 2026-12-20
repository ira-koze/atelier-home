# Atelier Home

A desktop dashboard for Obsidian. Plan your day, capture a jot, organize bookmarks or open an EPUB without leaving your vault. The standalone community edition works without an Atelier Hub installation, account or activation key.

## Try version 1.0.2

Start in a new vault or back up your existing one. This is an initial community build. It has been exercised in a simulated Obsidian environment, with native desktop testing still pending.

1. Download **main.js**, **manifest.json** and **styles.css** from [GitHub Releases](https://github.com/ira-koze/atelier-home-releases/releases/tag/1.0.2). The automatic source archives do not contain the built plugin.
2. Place the three files directly in `.obsidian/plugins/atelier-home/` inside your test vault. Use your custom configuration folder if you changed it.
3. Reload Obsidian. In **Settings → Community plugins**, enable community plugins and switch on **Atelier Home**.
4. Open the command palette and run **Open Atelier Studio Dashboard**. Choose **Capture** to add your first item. Automatic startup is off by default. Enable the Bookmarks space in settings to display it.

Use only one edition per vault. Other editions may use the same plugin ID. To update manually, close Obsidian and replace only those three files. Preserve your settings file.

## Files and privacy

The dashboard reads vault content and metadata. Creating, editing, organizing or deleting items can change notes and attachments. Default locations include `0-planning/Tasks`, `0-planning/Jots` and `3-resources/Bookmarks`. Review folder settings before using an existing vault. This version uses a new Jots folder and entry format, and reads imported tasks from `3-resources/Integrations/Synced/Imported-Tasks.md`. Older files and settings are not automatically migrated. Test with a copy first. Plugin settings are stored in the vault configuration directory. Treat settings, calendar URLs and connection information as private when syncing or sharing.

The dashboard works locally. External images and embedded content can contact their hosts. Online features can send searches, location, book information or URLs to providers such as Open Library, Google Books, Open-Meteo and bookmark sites. Calendar feeds and server integrations contact configured endpoints. Automatic bookmark and library lookups are disabled by default.

Optional speech, camera and gesture tools may request device permissions, use system speech services, download models or runtime files, or send audio to a configured endpoint. Some advanced options require separate software such as Docker or a voice service. These services are not included. Review their configuration before enabling them.

## License and support

Atelier Home 1.0.2 is a closed-source release. Copyright 2026 ira-koze. You may install and use this version for free. The terms of earlier releases remain unchanged. The bundled voice preview is attributed to [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) under [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

To report a problem, include your Obsidian and plugin versions and steps to reproduce it in a new vault. Leave out personal notes, settings files and credentials.

## Private build

Use Node.js 24. Run `npm ci`, `npm run build`, then `npm test`. The root `main.js` and `dist/main.js` are identical. Release only the three files under `dist/`. The distribution repository contains the public part of this README and the matching manifest.
