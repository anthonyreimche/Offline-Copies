# Offline Copies

Keep editing when the drive with your RAWs is unplugged. Pick the photos, and Safelight keeps a small copy of each on this computer. Develop works from the copies while the drive is away. Your edits are on the RAWs when it's back, with nothing to merge or relink.

## Using it

Open the **Offline Copies** panel in the Library.

- **Copy selected photos** or **Copy all photos** makes the copies. Nothing is copied until you ask. You can also right-click photos in the grid and choose **Make offline copies**.
- Unplug the drive, and open the project from the welcome screen as usual. Rate, edit, mask and crop.
- Plug the drive back in. Safelight notices within a few seconds and picks up the RAWs again.

The panel shows how many RAWs have a copy and the space the copies take. Click **With a copy** to show only those photos in the grid. **Remove all** removes the project's copies in one step, and **Remove everything** those of all your projects. Your photos and edits stay. Preferences ▸ Previews removes them too, even after this extension is uninstalled.

![Three castle photos are picked and copied for editing without their drive; With a copy then shows only the four photos that have one.](media/clip-copies.webp)

## The catalogue moves to this computer

A project's catalogue, which holds its ratings and edits, is normally in the folder with the photos, so it goes away with the drive. Before the first copy, Offline Copies asks to keep the catalogue on this computer from then on.

- Safelight copies the catalogue, its history and its previews. The one in the folder is left as it is and no longer updated.
- **Another computer that opens the same drive won't see the edits you make here.** If you work on one drive from two computers, use this on only one of them.
- A drive that comes back under another letter is recognized. When Safelight can't tell the folder from a copy of it on another drive, it asks.

### Moving it back

**Move the catalogue back…**, at the bottom of the panel or under **Preferences ▸ Previews**, puts the catalogue in the folder again, with what you did here. The project then needs its drive to open, and its copies are removed.

Before it changes anything, Safelight shows what changed on this computer and, if another computer used the folder meanwhile, what changed there. Both are kept. For a photo changed in both places, you choose whose changes it keeps. Both catalogues are also kept as they were, so you can go back to either.

## What a copy holds

A copy is linear, straight from the RAW, with its highlights above white kept. It is 3072 px on the long edge, or the size chosen in Preferences ▸ Previews ▸ Cached preview resolution when it is made. At 3072 px it takes about 40 MB, and 2 to 4 seconds to make on a fast computer, so 100 photos take about 4 GB and 5 minutes.

It is the same picture Develop edits from when the drive is there, so white balance, exposure, highlight recovery, lens corrections, masks, healing and crops look the same on both.

Without the RAW:

- Zoomed in to 100 %, the photo is softer than with the RAW, as the copy has fewer pixels. Judge sharpening, noise reduction and grain with the drive connected.
- Tools that read the file itself wait for it: matching the camera's own JPEG, for one.
- A photo without a copy shows its preview, and your edits to it are saved.
- Exports never use a copy. A photo whose RAW is away is skipped, and the export says so.
- XMP sidecars aren't written beside the RAWs. **XMP Tools** writes one the next time you change the photo.

When another app changes a RAW that has a copy, a new copy takes the old one's place once Safelight has read the RAW again: when you open the project with the drive there, or after **Re-import**. The panel shows it being made, and says so if it couldn't be.

Only RAWs are copied. JPEGs, TIFFs and other photos show their preview while the drive is away.

## Languages

The panel follows Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text.

## Install and develop

```bash
npm install
npm run check    # typecheck, build, then test
```

Needs the Safelight 3.3.1 desktop app (`api.library.offlineCopies`). Install **Developer Tools** from the Extensions store to load it from this folder; Safelight reads `dist/index.js`.

GPL-3.0-or-later.
