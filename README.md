# Our Story Website v2.1

This version fixes website media playback and adds persistent background music.

## Improvements
- Videos converted to browser-compatible H.264 Baseline + AAC with fast-start metadata.
- Songs cleaned to standard audio-only MP3 files.
- Background music starts after the user presses **Open Our Story** (required by browser autoplay rules).
- Floating speaker button enables or mutes background music.
- Video and song pages include dedicated Play buttons and loading/error messages.
- Background music pauses automatically while a video or chapter song is playing.
- Added the original click and transition sounds.
- Includes `.nojekyll` for GitHub Pages.

## Test locally in IntelliJ
1. Open this folder as the IntelliJ project.
2. Right-click `index.html`.
3. Choose **Open In > Browser**.
4. Press **Ctrl + Shift + R** to clear the old cached files.
5. Press **Open Our Story** once to allow browser audio.

## Replace an older version
Copy all files and folders from this project into the website repository, replacing the old files. Do not omit the `media` folder.
