# Atelier Home 1.0.4 for Windows

Download [the Windows installer](https://github.com/ira-koze/atelier-home-releases-1/releases/download/1.0.4/Atelier-Home-1.0.4-Windows.exe) on Windows 10 or 11 with .NET Framework 4.8. This executable is unsigned. If Windows blocks it, use the manual installation instructions in the project README. No administrator access is needed.

Close Obsidian. Choose a vault from the list or use **Browse...** to choose the folder containing .obsidian. Click **Install** and verify the full path before confirming. Reopen that vault in Obsidian Desktop 1.8.0 or newer. Go to **Settings > Community plugins**. If you trust the plugin, turn on community plugins and enable **Atelier Home**.

The installer works offline. It reads the local Obsidian vault list and adds main.js, styles.css, manifest.json, LICENSE and NOTICE under .obsidian/plugins/atelier-home. It checks the embedded files against the release hashes before moving them into place. It refuses existing destinations and linked vault, configuration or plugins folders. Custom configuration folder names are unsupported.

## Build and test

Run these commands from install on 64-bit Windows with Windows PowerShell 5.1, .NET Framework 4.8 and access to GitHub.

~~~powershell
powershell.exe -NoProfile -File .\build-windows.ps1
powershell.exe -NoProfile -STA -File .\test-windows.ps1
~~~

The build downloads missing assets into dist/payload and verifies every file against the public GitHub release API. The framework C# compiler produces dist/Atelier-Home-1.0.4-Windows.exe. Compiler timestamps and assembly IDs can differ between builds. Compare distributed executables with the published GitHub release digest.

The test uses the compiled assembly with a temporary vault and simulated vault list. It opens and closes the window, tests selection, verifies installed bytes and checks refusal and data preservation.
