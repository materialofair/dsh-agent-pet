# DSH Agent Pet · Two Yorkies and a chibi friend

[中文](README.md) · [Local preview](preview.html) · [MIT](LICENSE)

[Watch the 24-second preview](media/chibi-playtime.mp4)

Choose 自动出场 → 连播小剧场 to watch the full story or pick any of its five scenes. The girl high-fives 月饼 and shows her a butterfly. After nine seconds 布丁 takes a turn, bouncing a ball back and dancing to the beat of a pink light stick. Both dogs come together for the last six seconds to kiss her cheeks. Click the girl for a wink and a heart. Agent activity pauses play.

![A kiss on each cheek](assets/chibi-playtime.jpg)

布丁 (Buding) in blue and 月饼 (Yuebing) in yellow accompany the agent in DeepSeek Harness Web. The default automatic mode alternates solo visits and staggered joint entrances. The pair play two ball games and pick from 21 scenes, including nose kisses, high fives, tug-of-war, a rubber duck tussle, a dust cloud, bubble popping, milk, a shared quilt and a poop gag where only 月饼 takes a bite. Work pauses play. An idle nap lasts 16 seconds in automatic mode. You can also pin the pair or either dog in the studio. The illustrated animation sheets work locally without an image API key. The original two-minute video uses blue and gold paw prints beside their names.

**[Original two-minute dog demo](media/dsh-agent-pet-demo.mp4)** · [Fireworks and holiday scenes](media/dsh-festive.mp4) · [Nine more interactions](media/dsh-playmates.mp4) · [Solo visits, ball games and agent states](media/dsh-yorkies-demo.mp4)

![Playtime](assets/yorkies-play.png)

## Install

Use DSH Web with Node.js 22.19 or newer. Extract the folder somewhere permanent. Stop the running Web host, open a terminal inside the extracted dsh-agent-pet directory and run the following commands.

```bash
dsh plugin --profile web add "$PWD"
dsh --profile web
```

The local installation links the folder. Keep it in place. Remove the plugin with `dsh plugin --profile web remove dsh-agent-pet` and restart the host.

For an upgrade of a linked local installation, stop DSH Web, replace the plugin files in the existing location and restart DSH Web. Previously saved choices remain in effect. Open the palette button or the pet settings to select 自动出场 (automatic visits), the duo, 月饼, 布丁, or the original pet. A previous import or an explicit petFile remains the initial choice on upgrade. Switching preserves the most recent custom image. Importing or generating a new custom image replaces that slot.

Use the studio in automatic mode to preview a scene. When the agent is idle, 在桌宠上播放一次 plays it once on the overlay and then resumes the visit. The plugin is silent. Music and effects are exclusive to the demonstration video.

Select 圣诞礼物 to open a shared present, grow a Christmas tree and light its star. The Christmas scene is available year-round. The first joint visit starts with the complete 24-second story, then a ball game and fireworks. Other scenes include a rainbow shooting star, a butterfly, falling petals, snow, shrinking spells and a confetti party. Click an idle dog to wave and trigger a short burst in automatic mode. After one minute of idle time the dogs fall asleep. Thinking, tool execution, pending interaction, completion and error take priority. Drag to move. Hide with the × button and restore with the paw button.

## Assets and development

Open preview.html from the extracted folder to watch a short playtime demo or loop the full story, any of the 21 interactions or eight agent poses. The two independent tracks require this plugin. A PNG import alone displays a fixed character choice. Keep parts.png, motion.png and guest.png with the plugin. The last file holds the illustrated faces for the five guest scenes. Automatic mode uses motion.png for 24-frame trots, head tilts and waves. Each cycle fills two rows of 12 cells at 224 × 224 pixels. The upper half holds 布丁 and the lower half holds 月饼. The three importable sheets use six columns and eight rows, with a 384 × 256 cell for the duo and 256 × 256 for each solo. The renderer in tools uses Playwright and Chromium only when rebuilding artwork. Run `npm test` and `npm run check` for verification.

Based on [materialofair/dsh-agent-pet](https://github.com/materialofair/dsh-agent-pet) at ebafb85, forked from [Noah-wang/dsh-agent-pet](https://github.com/Noah-wang/dsh-agent-pet). The package excludes source photos, videos and credentials. Online generation is optional and sends the submitted description to your configured provider.
