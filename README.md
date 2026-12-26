# Glass Player

A glassy, customizable Spotify player for Windows. It needs Spotify Premium.

**[Download the latest version](https://github.com/Onii-Dev/Glass-Player/releases/latest/download/GlassPlayer-Setup.exe)**

On first run, follow the steps on screen to connect your account. You register your own free app on
Spotify's developer dashboard, with the redirect URI `http://127.0.0.1:8888/callback`.
Your sign-in and settings stay on your PC.

Shortcuts: Space play/pause, Left/Right skip 10 seconds, N next, P previous, L like, Q queue,
M mini player, F full screen view, S share, / search.

These also work from any other app, and can be changed in Options: Ctrl+Alt with Space (play/pause),
Left/Right (previous/next), Up/Down (volume), L (like) and M (mini player).

Closing the window keeps the music playing in the tray, next to the clock. Right-click the icon to exit.

In playlists you can edit, drag songs to reorder them, or press Alt+Up/Down on a selected song.

## Working on it

- `web/` is the player itself.
- `desktop/` is the Windows app, updater and installer. `desktop/build.sh` builds it on Linux (needs `dotnet-sdk-8.0` and `nsis`).
- To release a new version, change `<Version>` in `desktop/GlassPlayer.csproj` and push to `main`.
  GitHub builds it, tests it on Windows and publishes it. Installed copies then offer the update.

Not affiliated with or endorsed by Spotify.
