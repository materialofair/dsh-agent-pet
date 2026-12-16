# DSH Agent Pet · Two Yorkies

[中文](README.md) · [Local preview](preview.html) · [MIT](LICENSE)

Two small dogs in quilted vests accompany the agent in DeepSeek Harness Web. Choose the pair or either dog in the studio. The illustrated animation sheets work locally without an image API key. The pets have descriptive outfit labels in the picker and no name badges.

![Eight animations](assets/yorkies.gif)

## Install

Use DSH Web with Node.js 22.19 or newer. Extract the folder somewhere permanent. Stop the running Web host, open a terminal inside the extracted dsh-agent-pet directory and run the following commands.

```bash
dsh plugin --profile web add "$PWD"
dsh --profile web
```

The local installation links the folder. Keep it in place. Remove the plugin with `dsh plugin --profile web remove dsh-agent-pet` and restart the host.

Open the palette button or the pet settings to select the duo, the yellow vest, the blue vest, or the original pet. A previous import or an explicit petFile remains the initial choice on upgrade. Switching preserves the most recent custom image. Importing or generating a new custom image replaces that slot.

Click an idle dog to wave. After one minute of idle time the dogs fall asleep. Thinking, tool execution, pending interaction, completion and error take priority. Drag to move. Hide with the × button and restore with the paw button.

## Assets and development

Open preview.html from the extracted folder to play any of the eight loops. All sheets in pets/yorkies use six columns and eight rows, with a 384 × 256 cell for the duo and 256 × 256 for each solo. The renderer in tools uses Playwright and Chromium only when rebuilding artwork. Run `npm test` and `npm run check` for verification.

Based on [materialofair/dsh-agent-pet](https://github.com/materialofair/dsh-agent-pet) at ebafb85, forked from [Noah-wang/dsh-agent-pet](https://github.com/Noah-wang/dsh-agent-pet). The package excludes source photos, videos and credentials. Online generation is optional and sends the submitted description to your configured provider.
