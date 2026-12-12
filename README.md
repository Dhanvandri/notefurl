# Notefurl

Notefurl is an offline work journal for anyone who wants to keep track of what they do each day. Log what you finished, note blockers and follow-ups, and find past entries by date or search when preparing an update or review. Your notes stay on your device.

Notefurl is also a modern way to keep a diary. Use the same calendar for personal entries, with one-time or recurring reminders for anything you want to follow up on. The app opens with an editable example entry.

## Open Notefurl

[Download Notefurl from the official website](https://dhanvandri.github.io/notefurl/#downloads). Choose Windows x64, macOS Apple silicon, macOS Intel, or Linux x64. The website also has the SHA-256 checksums for verifying your installer.

- **Windows** — run the `.exe` installer and open Notefurl from Start.
- **macOS** — open the `.dmg` and drag Notefurl to Applications. Check **Apple menu → About This Mac** to find your chip or processor.
- **Linux** — make the `.AppImage` executable, then run it.

To update an existing installation, quit Notefurl and install the new build over the existing app. On Linux, replace the old AppImage. The update uses the same local profile, including activities and reminders saved under Daybook.

Windows builds are unsigned. macOS builds use ad-hoc signing and aren't notarized. Your operating system may warn you or block the downloaded package. If it does, use the source commands below. Linux AppImages require FUSE on most distributions. On supported builds, `./Notefurl-<version>-linux-x86_64.AppImage --appimage-extract-and-run` is another way to start the app if FUSE is unavailable. Replace the placeholder with the package filename. The AppImage launches with Electron’s sandbox and requires a Linux system that supports it.

## Optional AI and local security

In the desktop app, open **Data → Ask Notefurl** to enable local AI. Quick can search, add activities and set reminders. Plan can also propose moving named items. AI starts off by default. Downloading a model and engine contacts Hugging Face and GitHub. Questions run on your device.

**Review every proposed change.** AI can make mistakes. Instructions hidden in pasted text or calendar content can mislead the model (prompt injection). Check the activity, date, time and repeat setting before confirming. Cancel any unexpected suggestion.

**Protect your device.** Notefurl does not encrypt calendar files, backups or temporary AI prompts. Someone with access to your unlocked account could read or change your calendar and approve suggestions. Notefurl verifies model and engine files before use, but someone who controls your device could also tamper with the app or its checks. Lock your screen, use device encryption and keep backups private.

## Record your day and manage reminders

- Choose a date to open its journal and reminders. Calendar tiles preview activities, and the category filter narrows the calendar and journal together. Use Search to find an older entry.
- Use the quick capture buttons or press `Alt+N` for an activity, `Alt+R` for a reminder, `Alt+/` for search, and `Alt+T` for today. Arrow keys move between calendar dates.
- Choose a local date and time for a one-time, daily, or weekly reminder. Notefurl checks while open or minimized. Native banners depend on your notification settings. Closing the last window quits the app on Windows and Linux. On macOS, it stays running until you choose **Quit Notefurl**.
- **Coming up** shows the next occurrence of upcoming reminders over the next seven days.
- For alerts when Notefurl has quit, export **Calendar (.ics)** and import the file into a calendar app that supports imported alarms.
- **Auto** switches to dark mode at 6 p.m. and back to light mode at 6 a.m. in your local time. Choose **Light** or **Dark** to pin a theme.

## Back up and move your data

Open **Data** to save a JSON backup or import a version 1 or 2 backup. Earlier Daybook backups can also be imported. Import matches records by ID and retains other records already present. Use **Export CSV** for a spreadsheet of activities. Keep personal exports outside the repository.

Notefurl opens the existing `daybook-data.json` in the original Daybook profile so activities, reminders and their history carry over. The browser edition uses a separate browser profile. For a local browser version, open the root [index.html](index.html). Use JSON backup and import to move between the two editions.

## Run and test from source

Install Node.js 24 and npm. Clone or download this repository and run the following in its root directory.

```sh
npm ci
npm test
npm start
```

Initial setup downloads Electron and the build tools. Use `npm run smoke` from a graphical session for the Electron integration check. The GitHub Actions workflow runs unit tests and the smoke test before packaging each target. The smoke test uses temporary data.

## Package locally

Run the command for your operating system and architecture. Packages are written to `dist/`.

```sh
npm run dist -- --win --x64
npm run dist -- --mac --arm64
npm run dist -- --mac --x64
npm run dist -- --linux --x64
```

Desktop builds skip changes limited to the README and website files in `docs/`. To build all desktop installers on demand, choose **Actions → Build Notefurl Desktop → Run workflow**. For general macOS distribution, configure Developer ID Application signing and notarization before packaging. [Electron Builder signing documentation](https://www.electron.build/v26/docs/mac/)

The landing page source is in [docs/](docs/). GitHub Pages publishes the `/docs` folder from `main`.
