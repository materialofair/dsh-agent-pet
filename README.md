# DSH Agent Pet · 自动出场

两只长毛小狗会在 DeepSeek Harness Web 的右下角陪你工作。默认开启 **自动出场**。有时蓝衣先来，有时黄衣先来，偶尔两只前后脚跳进来。碰面后它们会传球、追球，一只先跑开，另一只留下陪你。内置动画在本机播放，无需图片服务或 API Key。

[English](README.en.md) · [本地预览](preview.html) · [MIT](LICENSE)

**[观看 40 秒动作与玩法演示](media/dsh-yorkies-demo.mp4)** · [下载 MP4](https://github.com/materialofair/dsh-agent-pet/raw/refs/heads/main/media/dsh-yorkies-demo.mp4)

![自动出场](assets/yorkies-play.png)

## 升级与玩法

- 从上一版升级时，先退出 DSH Web。若已用本地目录安装，直接将新版插件文件覆盖到原目录，再启动 DSH Web。首次安装见下文。
- 之前手动选过固定形象的用户，打开 **设置 → 宠物 → 自动出场**。选择会自动保存。随时可以切回双犬同框、黄衣或蓝衣。
- 进入自动模式时，每只狗各有三分之一的机会先单独出现，另有三分之一的机会两只先后到场。单独陪伴时间随机为 5 到 10.5 秒。玩完后留下的小狗轮换。
- 思考、执行工具、等待确认、完成和出错会暂停玩耍并显示对应动作。空闲后接着玩。连续空闲 60 秒后打盹 16 秒，再自动醒来。固定模式保留点击唤醒。
- 关闭动画或使用系统的减少动态效果设置时，自动模式显示安静的双犬同框。关闭后重新开启动画会重新安排出场。
- 插件用两张独立的精灵表控制小狗的移动和互动。单独导入 PNG 可以在其他兼容插件里显示固定形象，自动玩耍需要安装本版插件。
- 用浏览器打开 `preview.html` 可直接看自动演示。为方便预览，演示缩短了等待时间。点击下方的动作可以单独查看，点「继续玩耍」恢复自动出场。

## 安装

使用已安装 DSH 的电脑和 Node.js 22.19 或以上版本。解压后，把整个 `dsh-agent-pet` 文件夹放在以后可以一直保留的位置。先关闭现有 DSH Web，在该文件夹里打开终端。

macOS 和 Linux

```bash
dsh plugin --profile web add "$PWD"
dsh --profile web
```

Windows PowerShell

```powershell
dsh plugin --profile web add "$($PWD.Path)"
dsh --profile web
```

DSH 会链接这个目录，安装后请保留它。如果有同名旧版本，先检查 Web profile 当前的安装来源，避免同时加载两份插件。本版沿用原插件的本地数据目录。已有导入形象或自定义 petFile 时，第一次启动会继续显示它。进入 **设置 → 宠物** 或点击宠物旁的 🎨，选择 **自动出场** 或固定形象即可。形象选择保存在当前 DSH 环境中。

卸载命令为 `dsh plugin --profile web remove dsh-agent-pet`，完成后重启 DSH Web。

## 使用

![宠物工作室](assets/yorkies-studio.png)

- 点击空闲或睡着的小狗，它会抬爪问好。按 Tab 键聚焦后也可以按 Enter 或空格。
- 拖动小狗可以移动位置。点右上角的 × 隐藏，点 🐾 显示。设置页可控制气泡、动画和位置。
- 工作室里点单个动作预览，或选择播放动作预演。预演只影响工作室里的小狗。
- 切换内置形象会保留最近一次自定义形象。导入或在线绘制新图会替换上一次自定义形象。删除自定义形象前会要求确认。
- 如需单独看动画，直接用桌面浏览器打开解压后的 `preview.html`。它从同目录下的 pets 文件夹读取素材，可以切换形象、单独播放某个动作或下载 PNG。

## 动画表

透明 PNG 每行一组动作，每组从左到右播放六帧。双犬同框单格为 384 × 256，两套单犬单格均为 256 × 256。下方三张图也可以在支持逐帧精灵表的原版插件中直接导入。

| 形象 | 文件 | 尺寸 |
| --- | --- | --- |
| 双犬同框 | [duo.png](pets/yorkies/duo.png) | 2304 × 2048 |
| 黄衣 | [yellow.png](pets/yorkies/yellow.png) | 1536 × 2048 |
| 蓝衣 | [blue.png](pets/yorkies/blue.png) | 1536 × 2048 |

原版导入时填写形象名称和至少 8 个字符的外观描述，展开「用别的 AI 生成」并上传 PNG。手动指定网格时填 6 列、8 行。休息和问好在本定制版中自动触发。

| 行 | 状态 | 动作和触发条件 |
| --- | --- | --- |
| 1 | idle | 待机时呼吸、眨眼和摆尾 |
| 2 | thinking | 思考时抬爪托住下巴 |
| 3 | running_tool | 工具运行时迈步小跑 |
| 4 | waiting_approval | 当前会话有待确认请求时歪头抬眼 |
| 5 | done | 完成时双爪举起、跳起再落地 |
| 6 | error | 出错时低头垂耳 |
| 7 | resting | 连续空闲 60 秒后趴在前爪上打盹 |
| 8 | greeting | 初次显示、空闲时切换到小狗或轻点小狗时挥爪 |

后两组由内置小狗的客户端触发。自动出场模式暂停时会保留上次的出场顺序。

## 配置和数据

保持原插件的设置方式，可在 profile 的 patch 层覆盖。选择和偏好分别存入数据目录的 companion.json 和 prefs.json。上次导入或生成的文件单独存储。

| 配置 | 默认值 | 用途 |
| --- | --- | --- |
| dataDir | DSH_HOME 下的 agent-pet | 用户形象与设置 |
| petFile | 可选 | 自定义单帧宠物配置，未指定时工作室仍可选 Momo |
| idleAfterMs | 2400 | 完成或出错后恢复待机的毫秒数 |
| apiKeyEnv | OPENAI_API_KEY | 仅在线绘制使用的凭据引用 |
| model | gpt-image-2 | 在线绘制模型 |
| quality | medium | 在线绘制质量 |
| baseURL | https://api.openai.com/v1 | 在线绘制服务地址 |

仅使用小狗无需在线绘制。工作室中主动提交「开始绘制」会将描述发给配置的图片服务，可能产生费用。插件包只包含绘制后的精灵表、代码与演示文件。原始照片、视频和凭据均未打包。详见 [SECURITY.md](SECURITY.md)。

## 开发

本版基于 [materialofair/dsh-agent-pet](https://github.com/materialofair/dsh-agent-pet) 的 ebafb85，原项目为 [Noah-wang/dsh-agent-pet](https://github.com/Noah-wang/dsh-agent-pet)。保留原来的模块加载方式和 React 客户端。日常安装只用已经打包的 PNG。

- 运行 `npm test` 和 `npm run check` 验证服务端、状态映射、形象切换与存储。
- `tools/yorkies.js` 为分层 Canvas 矢量绘制源码，耳朵、眼睛、毛发、爪子、背心和尾巴可单独调整。重新出图时在开发目录安装 Playwright 和 Chromium，再运行 `node tools/render-yorkies.mjs`。也可以通过环境变量 CHROMIUM 指定浏览器可执行文件。脚本会检查每一格的透明边距。
- `lib/companions.js` 定义内置选项，`lib/client.js` 中的 createShow、focusScene 和 drawShow 分别处理场景编排、任务优先级和逐帧绘制，离线预览和 DSH 使用相同的播放逻辑。切换请求仅接受预设选项键。

![DSH Web 实机预览](assets/yorkies-in-dsh.png)
