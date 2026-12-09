# Cue Margin

A caption editor for teachers and video volunteers who want viewers to have time to read each subtitle. Open a plain WebVTT track, choose a reading pace and review individual timing changes. The editor checks how much room is left before the next subtitle.

[Try Cue Margin](https://dinhkhang199.github.io/cue-margin/)

## Walkthrough

1. Open the paper-folding example. The first instruction has 40 visible characters and stays on screen for 1.3 seconds, about 30.8 characters per second. Two cues exceed the selected target of 16.

   ![The example track with two cues above the selected pace](review.png)

2. Extend cue 1 by 1.200 seconds. It now stays on screen for 2.500 seconds, exactly 16 characters per second. Cue 3 can gain only 0.550 seconds while preserving the 100 ms gap. It stays flagged, so the editor can consider shorter wording or a different cut of the video.

   ![Adjusted track with one cue still above the target after using the available gap](adjusted.png)

3. Choose a pace and gap that suit the material. All controls work from the keyboard. Download the reviewed track to check its timing against the video.

   ![The example on a narrow screen with a target of twelve characters per second](mobile.png)

## How timing is calculated

The app counts grapheme clusters, including spaces, after normalizing whitespace. The earliest end that meets the chosen target equals the start plus the required reading time, rounded up to the nearest millisecond. An extension must also leave space for the requested gap before the next cue. The editor preserves original start times and caption wording. An existing short gap can limit further changes.

The final cue keeps its original end because a caption track alone does not establish media duration. The suggested paces are adjustable editing preferences. A score cannot establish comprehension, determine synchronization with speech, or replace testing with viewers.

## Format and privacy

Supported input is a single, time-ordered UTF-8 WebVTT track with plain text, optional cue identifiers and multiline captions. Settings, markup, encoded entities, overlapping cues and metadata blocks produce an error. Invalid input leaves the active review intact. Files and pasted text are processed in memory. The app uses no accounts, storage, analytics, network API or external libraries.

## Run and verify

Open `index.html` in a current browser with `Intl.Segmenter`. Run `node check.cjs` for the parser, Unicode and timing checks. The interface was exercised in Chrome at desktop and mobile widths with an actual download and reimport.

## Credits

Created for Hack4Service AccessHack. OpenAI Codex designed, implemented and tested this prototype and wrote its original synthetic captions at the account holder's request. The account holder commissioned the work. No participant user study has been conducted.
