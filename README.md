# Cue Margin

Cue Margin gives caption editors a way to hear a line, see when the words disappear, and decide whether to extend or shorten them. A teacher can try it with the included paper-folding exercise or attach a local teaching video. Files stay in the browser tab.

[Open the caption timing studio](https://dinhkhang199.github.io/cue-margin/) · [Watch the 65-second demo with narration and English captions](https://dinhkhang199.github.io/cue-margin/demo.mp4)

## Try the difference

1. In the paper-fold example, cue 1 has 40 characters in 1.300 seconds. Choose **Extend 1.200 s**. The preview pauses at the original endpoint. Switch between **Original** and **Edited**. The original caption has disappeared, while the revised one is still on screen. Both preview modes use the same clock.

   ![Desktop editor showing the four original cues and local playback controls](review.png)

2. Cue 3 has only 0.550 seconds available before the next cue's reserved gap. Extending it leaves it above the reading target. Choose **Edit wording**, try “Press the crease.” and compare the text at the same time. Editors can undo timing and wording changes independently.

   ![Adjusted example with the third cue still above the selected reading target](adjusted.png)

3. Open a UTF-8 WebVTT or SubRip track and attach a local MP4 or WebM supported by your browser. Select a cue number to seek to its start, use **Above target only** to narrow the review, and export in the imported format.

   ![Cue Margin on a 390-pixel viewport](mobile.png)

## Keep edits while reviewing

- **Review first draft** reopens the first unsaved cue, even if a filter or page change hid it. Use **Save wording** for each draft.
- **Review pasted text** returns to the paste box. **Load text** imports its contents as a replacement track. To start over in the box without changing the active track, choose **Discard pasted changes**.
- **Export captions** includes timing changes and saved wording. Check the downloaded file before closing the tab. Cancelling the download may require exporting again.

The editor asks before replacing a track with pending changes. It also requests a browser warning when leaving the page. Mobile browsers sometimes close tabs without showing that warning. Files and drafts stay in the tab.

## Timing and file support

Reading pace uses Unicode grapheme clusters. Internal spaces count individually. A line break counts as one separator, and leading and trailing whitespace is excluded from the rate. The export preserves the actual caption text. A proposed end can extend up to the next cue's start less the selected minimum gap. The last cue retains its original end. Adjust the target to the audience and check synchronization with the actual speech.

Plain single-track WebVTT and SRT support multiline captions and cue identifiers. Numbered SRT identifiers survive export. Positioning, markup, encoded entities, metadata blocks and overlapping cues are outside the supported input. A rejected import leaves the current review available. Export before closing the tab or replacing the track.

## Reproduce

Open index.html in a current browser with Intl.Segmenter. No install, backend, analytics or account is required. Run `node check.cjs` for the parser and timing tests. The browser walkthrough was tested with Chrome, a real local MP4, a Vietnamese SRT, an actual downloaded file, invalid input, keyboard playback and viewport widths from 320 to 1280 CSS pixels.

To check draft recovery in a browser, install Python Playwright, run `python -m playwright install chromium`, then run `python test_drafts.py`. To use an installed Chrome instead, run `python test_drafts.py --chrome`. This test opens a local file offline and checks both formats at four widths.

## Credits

The account holder commissioned the project and requested a developer evaluation and revision. OpenAI Codex designed the interface, implemented and tested the editor, and wrote the synthetic example captions. We have not conducted a participant usability study.
