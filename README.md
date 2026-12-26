# Pipsprout

A small offline learning app for kids, built with Tauri. It runs on Windows and Android.

## What's inside

- **Flashcards:** English letters, numbers and Urdu letters
- **Memory tiles:** remember which tiles lit up
- **Falling Blocks:** stack the pieces and clear lines
- **Slide puzzle:** 3×3, 4×4 or 5×5. Tap, drag or swipe to move tiles.
- **Parent Zone:** dark/light mode, a play timer and a parent PIN

## For parents

- The first time you open the Parent Zone, you choose a PIN (4 to 8 numbers).
- Set a timer under **Screen time & lock**. When time is up, the app locks until the PIN is entered.
- To change card range, speed or order, tap the gear on a flashcard screen.

Everything is saved on the device. There are no accounts.

## Run it

You need Node.js, Rust and the Tauri prerequisites.

```
npm install
npm run dev
```

Make a Windows installer:

```
npm run build
```

## Put it on an Android phone

You need Java 17, the Android SDK and the NDK. Turn on USB debugging and connect one phone.

On a fresh copy of the project, run this once first:

```
npx tauri android init
```

Then:

```
npm run android:install
```

To build APKs for both 64-bit and 32-bit phones without connecting one, run `npm run android:apks`. They're saved in `release/`.

The APK is signed with a debug key, which is fine for your own phone but not for the Play Store.

## Where things are

| Folder | What's in it |
|---|---|
| `desktop-ui/` | The whole app: HTML, CSS and plain JavaScript (used on Android too) |
| `src-tauri/` | The small Rust shell and app settings |
| `scripts/` | The Android build and install scripts |

## License

MIT. See [LICENSE](LICENSE).
