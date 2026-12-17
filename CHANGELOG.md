# Changelog

All notable changes to this project are documented in this file.

## 0.5.0-yorkies.7

- Give 月饼 and 布丁 separate turns with their chibi friend. Let both dogs kiss her cheeks at the end.
- Redraw the portrait with fine glasses, wispy bangs and a white flower clip. Add a side-facing seated pose, elbow bends and a two-handed resting pose.
- Play the 24-second story or select its five scenes separately in the studio and offline preview. Keep the 16 dog-only games.
- Replace the demo, soundtrack accents and screenshots. Test cast changes, paw contact, the ending and the guest artwork route.

## 0.5.0-yorkies.6

- Add a chibi guest with articulated arms, a moving gaze and two heart-shaped light sticks.
- Play high fives, catch, a concert dance and a cuddle from the studio or offline preview. Tap the guest to wink. Keep dog greetings and agent interruptions.
- Add a 24-second demo with music and centered captions.

## 0.5.0-yorkies.5

- Use 月饼 for the dog in yellow and 布丁 for the dog in blue in the studio, preview and demos. Existing saved selections keep their identifiers.
- Tuck the legs behind the vests and stagger footfalls, ear movement and tail motion during the trot. Let the dogs look up and tilt their heads at different times while waiting for approval.
- Add 24-frame trot, head tilt and wave cycles to automatic mode and refresh the six-frame importable sheets.
- Update all three 40-second videos and the full two-minute demonstration, including the original music and chapters.

## 0.5.0-yorkies.4

- Add fireworks, a Christmas present, a rainbow shooting star, a butterfly, a snowman, magic and a confetti party.
- Celebrate greetings and completed tasks with two brief bursts in automatic mode. Pause the show during other work.
- Expand the picker and offline preview to 16 interactions and include a 40-second effects video.

## 0.5.0-yorkies.3

- Add nine two-dog interactions with a shuffled playlist, a studio picker and one-shot playback on the overlay.
- Add side profiles, animated paws, quilted sleeves, tails and expressions. Draw toys and effects in the same coordinate space as the dogs.
- Keep the poop gag exclusive to the dog in yellow. Both dogs can drink milk.
- Include a new 40-second video and offline scene controls. Keep work states, reduced motion and fixed pet selections intact.

## 0.5.0-yorkies.2

- Make alternating solo and joint visits the default, with independent motion, greetings and two ball games.
- Pause the game for agent events, user interactions and naps. Preserve manual choices.
- Reuse the live renderer in the offline preview.

## 0.5.0-yorkies.1

- Add a local duo, two solo sheets, a persistent picker and an offline preview.
- Add idle naps, click-to-greet, separate animation tempos and direct pose selection.
- Support legacy pending interaction hooks and the DSH 0.3 session status API.

## 0.5.0 - 2026-09-08

- The pet now actually animates. A generation produces a 6×8 frame-by-frame
  sheet — eight states, six frames each — instead of one static pose per state.
- Play the current state's row with CSS `steps()`, advancing
  `background-position-x` one cell per frame. Nothing decodes an image.
- Position cells in pixels rather than percentages; percentage offsets do not
  land on cell boundaries once frames advance.
- Drop the import divisibility check. The UI scales the sheet onto its own cell
  grid, so a 1024-wide sheet split into 6 frames is fine.
- Keep older pose grids and single-frame pets rendering unchanged; the layout
  records which kind it is.
- Detect the grid on import instead of asking. The browser reads the alpha
  channel and counts the transparent gutters between cells, which resolves the
  eight-row sheet, the older four-column one, and a single image correctly. The
  column/row inputs move behind a collapsed override for sheets with no
  transparent background.

## 0.4.0 - 2026-09-08

- Add a Pet section to Settings with the full studio and appearance controls,
  so generating a pet no longer requires discovering the hover-only 🎨 button.
- Persist position, hidden state, bubble, and animation preferences on the
  host. They previously lived in component state and were lost on every reload.
- Add `GET`/`POST /api/agent-pet/prefs` with validation, clamping, atomic
  writes, and a revision that lets the overlay ignore its own echo while
  dragging.
- Register the settings page through `slots.inject`, so a profile without the
  settings shell simply skips it.

## 0.3.0 - 2026-09-08

- Give every state its own pose: one generation now produces a 4×2 sprite sheet
  of eight poses instead of a single frozen image.
- Render the matching cell with CSS `background-position`, so no image decoding
  is needed on either side.
- Add prompt export: copy a self-contained sprite-sheet prompt and generate the
  pet in any other image AI. No API key and no provider charges.
- Add sprite-sheet import: bring back a PNG generated elsewhere, with an
  adjustable grid for AIs that lay out differently.
- Keep single-frame pets working; the packaged default and any earlier
  generated pet still render undistorted.

## 0.2.0 - 2026-09-08

- Add the AI Pet Studio: describe a pet, pick a style, and generate a
  transparent PNG avatar from the Web UI.
- Add authenticated host routes for generation status, avatar, generation, and
  restoring the packaged default.
- Resolve the image provider key through the DSH credential service; the key
  never reaches browser state or API responses.
- Store generated avatars atomically below the DSH data directory and reload
  them on restart.
- Accept OpenAI-compatible endpoints that return an image URL instead of inline
  base64; the host downloads it over HTTPS only, without redirects, and stores
  it only after PNG validation.

## 0.1.0 - 2026-09-08

- Add the Momo cloud-cat overlay to the DSH Web UI.
- React to agent, tool, approval, completion, and error states.
- Add draggable, hide, and restore interactions.
- Add declarative local `pet.md` configuration with safe asset validation.
- Add a local state API for development and hardware integration.
