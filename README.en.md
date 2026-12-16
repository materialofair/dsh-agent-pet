# DSH Agent Pet · Two Yorkies

[中文](README.md) · [Local preview](preview.html) · [MIT](LICENSE)

Two small dogs in quilted vests accompany the agent in DeepSeek Harness Web. The default automatic mode alternates solo visits and staggered joint entrances. The pair greet one another, pass a ball and chase it before one leaves. Work pauses play. An idle nap lasts 16 seconds in automatic mode. You can also pin the pair or either dog in the studio. The illustrated animation sheets work locally without an image API key. The pets have descriptive outfit labels in the picker and no name badges.

**[Watch the 40-second animation and playtime demo](media/dsh-yorkies-demo.mp4)** · [Download MP4](https://github.com/materialofair/dsh-agent-pet/raw/refs/heads/main/media/dsh-yorkies-demo.mp4)

![Playtime](assets/yorkies-play.png)

## Install

Use DSH Web with Node.js 22.19 or newer. Extract the folder somewhere permanent. Stop the running Web host, open a terminal inside the extracted dsh-agent-pet directory and run the following commands.

```bash
dsh plugin --profile web add "$PWD"
dsh --profile web
```

The local installation links the folder. Keep it in place. Remove the plugin with `dsh plugin --profile web remove dsh-agent-pet` and restart the host.

For an upgrade of a linked local installation, stop DSH Web, replace the plugin files in the existing location and restart DSH Web. Previously saved choices remain in effect. Open the palette button or the pet settings to select 自动出场 (automatic visits), the duo, the yellow vest, the blue vest, or the original pet. A previous import or an explicit petFile remains the initial choice on upgrade. Switching preserves the most recent custom image. Importing or generating a new custom image replaces that slot.

Click an idle dog to wave. After one minute of idle time the dogs fall asleep. Thinking, tool execution, pending interaction, completion and error take priority. Drag to move. Hide with the × button and restore with the paw button.

## Assets and development

Open preview.html from the extracted folder to watch a short playtime demo or play any of the eight loops. The two independent tracks require this plugin. A PNG import alone displays a fixed character choice. All sheets in pets/yorkies use six columns and eight rows, with a 384 × 256 cell for the duo and 256 × 256 for each solo. The renderer in tools uses Playwright and Chromium only when rebuilding artwork. Run `npm test` and `npm run check` for verification.

Based on [materialofair/dsh-agent-pet](https://github.com/materialofair/dsh-agent-pet) at ebafb85, forked from [Noah-wang/dsh-agent-pet](https://github.com/Noah-wang/dsh-agent-pet). The package excludes source photos, videos and credentials. Online generation is optional and sends the submitted description to your configured provider.
