# Atelier Home

[![Watch the Atelier Home video tour for Obsidian](media/atelier-home.webp)](https://ira-koze.github.io/atelier-home/)

**[Install Atelier Home →](https://ira-koze.github.io/atelier-home/install/)** · [▶ Watch the full tour (0:52)](https://ira-koze.github.io/atelier-home/)

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

A desktop dashboard for Obsidian. Plan your day, capture a jot, organize bookmarks or open an EPUB without leaving your vault. The standalone community edition works without an Atelier Hub installation, account or activation key.

## Install version 1.0.4

Use Obsidian 1.8.0 or later on desktop. Try a new vault or back up your vault first. This community build has passed simulated checks. Testing in the desktop app is still pending.

1. Close Obsidian. [Choose the offline Windows installer or the desktop ZIP](https://ira-koze.github.io/atelier-home/install/). The unsigned Windows installer is for fresh installs with the default configuration folder.
2. Reopen your vault. In **Settings → Community plugins**, turn on community plugins and enable **Atelier Home**.
3. Run **Open Atelier Studio Dashboard** from the command palette. Choose **Capture** to add your first item. Automatic startup is off by default. Enable the Bookmarks space in settings to display it.

Use one edition per vault. To update the same edition, close Obsidian and copy only `main.js`, `manifest.json` and `styles.css` from the ZIP into the existing plugin folder. Keep your settings and other files.

## Files and privacy

The dashboard reads vault content and metadata. Creating, editing, organizing or deleting items can change notes and attachments. Default locations include `0-planning/Tasks`, `0-planning/Jots` and `3-resources/Bookmarks`. Review folder settings before using an existing vault. This version uses a new Jots folder and entry format, and reads imported tasks from `3-resources/Integrations/Synced/Imported-Tasks.md`. Older files and settings are not automatically migrated. Test with a copy first. Plugin settings are stored in the vault configuration directory. Treat settings, calendar URLs and connection information as private when syncing or sharing.

The dashboard works locally. External images and embedded content can contact their hosts. Online features can send searches, location, book information or URLs to providers such as Open Library, Google Books, Open-Meteo and bookmark sites. Calendar feeds and server integrations contact configured endpoints. Automatic bookmark and library lookups are disabled by default.

Optional speech, camera and gesture tools may request device permissions, use system speech services, download models or runtime files, or send audio to a configured endpoint. Some advanced options require separate software such as Docker or a voice service. These services are not included. Review their configuration before enabling them.

## License and support

Atelier Home 1.0.4 is released under the [MIT + NO CLAUDE License (MITNC-1.0)](https://github.com/the-shop/mitnc/blob/main/LICENSE), SPDX identifier `LicenseRef-MITNC-1.0`. Copyright (c) 2026 ira-koze. You may copy, modify, distribute, sublicense and sell the work under its terms. Earlier releases retain their original terms. The bundled voice preview is attributed to [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) under [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

To report a problem, include your Obsidian and plugin versions and steps to reproduce it in a new vault. Leave out personal notes, settings files and credentials.

## Private build

Use Node.js 24. Run `npm ci`, `npm run build`, then `npm test`. The root `main.js` and `dist/main.js` are identical. Release only the three files under `dist/`. The distribution repository contains the public part of this README and the matching manifest.
