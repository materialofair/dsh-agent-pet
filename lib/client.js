window.__ModuleLoader__.load({
  id: 'dsh-agent-pet',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')
    const inject = ['slots']

    const stateClass = {
      idle: 'idle', thinking: 'thinking', running_tool: 'working',
      waiting_approval: 'waiting', done: 'done', error: 'error',
    }

    const styleLabels = {
      auto: '自动挑选', pixel: '像素', sticker: '贴纸', plush: '毛绒',
      'flat-vector': '扁平矢量', '3d-toy': '3D 玩具',
    }

    const previewSequence = Object.freeze([
      { state: 'idle', label: '待机呼吸' },
      { state: 'thinking', label: '歪头思考' },
      { state: 'running_tool', label: '执行工作' },
      { state: 'waiting_approval', label: '等待确认' },
      { state: 'done', label: '完成跳跃' },
      { state: 'error', label: '低头犯愁' },
      { state: 'resting', label: '趴下打盹' },
      { state: 'greeting', label: '抬爪问好' },
    ])

    const MAX_NAME_LENGTH = 32
    const MAX_DESCRIPTION_LENGTH = 800
    const MIN_DESCRIPTION_LENGTH = 8

    function pendingForCurrent(snapshot, current) {
      return Boolean(current && snapshot && typeof snapshot.has === 'function' && snapshot.has(current))
    }

    function avatarUrl(revision) {
      return `/api/agent-pet/avatar?revision=${encodeURIComponent(revision || 'default')}`
    }

    // 打包自带的 pet.svg 是 180×160；单帧形象拿不到尺寸时沿用这个比例。
    const SINGLE_FRAME_RATIO = 180 / 160

    const FRAME_DURATION_MS = 130
    const yorkieTiming = {
      idle: 295, thinking: 190, running_tool: 86, waiting_approval: 330,
      done: 125, error: 218, resting: 430, greeting: 180,
    }

    const motionRows = { running_tool: 0, waiting_approval: 1, greeting: 2 }

    /** 状态 → 格子坐标。与 host 侧 sprite-sheet.js 的 cellForState 保持一致。 */
    function cellForState(sheet, state) {
      const columns = Math.max(1, (sheet && sheet.columns) || 1)
      const rows = Math.max(1, (sheet && sheet.rows) || 1)
      const poses = (sheet && Array.isArray(sheet.poses)) ? sheet.poses : []
      let index = poses.indexOf(state)
      if (index < 0) index = poses.indexOf('idle')

      if (sheet && sheet.kind === 'frames') {
        return { column: 0, row: index >= 0 && index < rows ? index : 0, frames: columns }
      }
      const total = columns * rows
      const cell = index >= 0 && index < total ? index : 0
      return { column: cell % columns, row: Math.floor(cell / columns), frames: 1 }
    }

    /**
     * 精灵表用 CSS background-position 取格，两端都不解码图片。
     * 按像素而不是百分比定位：动画版式要一帧一帧推进 background-position-x，
     * 百分比在 steps() 下算出来的位置和格子对不齐。
     */
    function spriteStyle(sheet, state, revision, height, motion) {
      const columns = Math.max(1, (sheet && sheet.columns) || 1)
      const rows = Math.max(1, (sheet && sheet.rows) || 1)
      const known = Boolean(sheet && sheet.width && sheet.height)
      const cellRatio = known ? (sheet.width / columns) / (sheet.height / rows) : undefined
      const base = {
        height: `${height}px`,
        backgroundImage: `url(${avatarUrl(revision)})`,
        backgroundRepeat: 'no-repeat',
      }

      // 单帧形象（默认宠物、老数据、用户只上传一张图）宽高比未知，
      // 用 contain 保证不变形——等价于以前 <img> 上的 object-fit: contain。
      if (columns === 1 && rows === 1) {
        return {
          ...base,
          width: `${Math.round(height * (cellRatio || SINGLE_FRAME_RATIO))}px`,
          backgroundSize: 'contain',
          backgroundPosition: 'center',
        }
      }

      const cell = cellForState(sheet, state)
      // 显示框的宽高比必须等于单格宽高比，否则背景会把宠物拉变形。
      const cellWidth = Math.round(height * (cellRatio || 1))
      const style = {
        ...base,
        width: `${cellWidth}px`,
        backgroundSize: `${columns * cellWidth}px ${rows * height}px`,
        backgroundPosition: `${-cell.column * cellWidth}px ${-cell.row * height}px`,
      }

      if (cell.frames > 1 && motion !== false) {
        // 关键帧把 x 从 0 推到整条带宽，steps() 保证每一步正好落在一格上。
        // 内联的 animation 会盖掉 CSS 里那套 transform 位移动效——形象自己会动了，
        // 再叠假动效只会抖。
        style['--agent-pet-strip'] = `${-columns * cellWidth}px`
        const ms = revision?.startsWith('yorkie-') ? yorkieTiming[state] : undefined
        style.animation = `agentPetFrames ${cell.frames * (ms || FRAME_DURATION_MS)}ms steps(${cell.frames}) infinite`
      }
      return style
    }

    const DEFAULT_GRID = { columns: 6, rows: 8 }

    /** 把一维的「这一列/行有没有内容」压成连续段的个数，忽略碎屑。 */
    function countRuns(filled, minimum) {
      let runs = 0
      let run = 0
      for (const value of filled) {
        if (value) {
          run += 1
        } else {
          if (run >= minimum) runs += 1
          run = 0
        }
      }
      return run >= minimum ? runs + 1 : runs
    }

    /**
     * 从图片本身反推网格：精灵表的格子之间必然有整列/整行完全透明的间隔，
     * 数一数「有内容的连续段」就是列数和行数。用户不需要知道什么是网格。
     *
     * 返回 `{ columns, rows, confident }`。图片几乎没有透明像素时无从判断
     * （多半是用户拿了带白底的图），confident 为 false，交由调用方回落。
     */
    async function detectGrid(dataUrl) {
      const image = await new Promise((resolve, reject) => {
        const element = new Image()
        element.onload = () => resolve(element)
        element.onerror = () => reject(new Error('无法读取这张图片'))
        element.src = dataUrl
      })
      // 采样即可，不需要全分辨率——顺带让大图也快。
      const scale = Math.min(1, 512 / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context.drawImage(image, 0, 0, width, height)
      const pixels = context.getImageData(0, 0, width, height).data

      const columnFilled = new Array(width).fill(false)
      const rowFilled = new Array(height).fill(false)
      let opaque = 0
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (pixels[(y * width + x) * 4 + 3] > 8) {
            columnFilled[x] = true
            rowFilled[y] = true
            opaque += 1
          }
        }
      }

      // 透明像素太少 = 这张图没有透明背景，间隔无从谈起。
      if (opaque / (width * height) > 0.95) return { confident: false }

      const columns = countRuns(columnFilled, Math.max(2, Math.round(width * 0.02)))
      const rows = countRuns(rowFilled, Math.max(2, Math.round(height * 0.02)))
      const sane = columns >= 1 && columns <= 12 && rows >= 1 && rows <= 12
      return sane ? { columns, rows, confident: true } : { confident: false }
    }

    /** 用人话说明这次导入认成了什么，而不是回吐一对数字。 */
    function describeImport(grid, detected) {
      if (grid.columns === 1 && grid.rows === 1) return '已导入这张图，作为单帧形象'
      const shape = `${grid.rows} 个状态，每个状态 ${grid.columns} 帧`
      if (!detected || detected.confident !== true) {
        return `已按标准版式导入（${shape}）。图片没有透明背景时认不出格子，如果对不上请在下面手动指定`
      }
      return `已导入：识别到 ${shape}`
    }

    /** 读成 data URL（给 canvas 识别用）和裸 base64（给上传用）。 */
    function readPng(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('读取文件失败'))
        reader.onload = () => {
          const dataUrl = String(reader.result || '')
          const comma = dataUrl.indexOf(',')
          if (!dataUrl.startsWith('data:image/png') || comma < 0) {
            reject(new Error('只接受 PNG 图片'))
            return
          }
          resolve({ dataUrl, base64: dataUrl.slice(comma + 1) })
        }
        reader.readAsDataURL(file)
      })
    }

    async function readJson(response) {
      try {
        return await response.json()
      } catch {
        return null
      }
    }

    // 工作室的内容体。弹窗和设置页共用同一份，只有外层包装不同。
    function PetStudioForm(props) {
      const generation = props.generation || {}
      const styles = Array.isArray(generation.styles) && generation.styles.length
        ? generation.styles
        : Object.keys(styleLabels)
      const nameState = React.useState(props.petName || '')
      const name = nameState[0]
      const setName = nameState[1]
      const descriptionState = React.useState(props.petDescription || '')
      const description = descriptionState[0]
      const setDescription = descriptionState[1]
      const styleState = React.useState(styles.includes(props.petStyle) ? props.petStyle : 'auto')
      const style = styleState[0]
      const setStyle = styleState[1]
      const busyState = React.useState('')
      const busy = busyState[0]
      const setBusy = busyState[1]
      const errorState = React.useState('')
      const error = errorState[0]
      const setError = errorState[1]
      const noticeState = React.useState('')
      const notice = noticeState[0]
      const setNotice = noticeState[1]
      const promptState = React.useState(null)
      const exported = promptState[0]
      const setExported = promptState[1]
      // 默认自动识别；只有识别错了用户才会去展开「手动指定」。
      const manualGridState = React.useState(null)
      const manualGrid = manualGridState[0]
      const setManualGrid = manualGridState[1]
      const previewingState = React.useState(false)
      const previewing = previewingState[0]
      const setPreviewing = previewingState[1]
      const previewIndexState = React.useState(0)
      const previewIndex = previewIndexState[0]
      const setPreviewIndex = previewIndexState[1]
      const fileInput = React.useRef(null)

      const missingKey = generation.available === false
      const trimmedName = name.trim()
      const trimmedDescription = description.trim()
      const ready = Boolean(trimmedName)
        && trimmedName.length <= MAX_NAME_LENGTH
        && trimmedDescription.length >= MIN_DESCRIPTION_LENGTH
        && trimmedDescription.length <= MAX_DESCRIPTION_LENGTH
      const locked = Boolean(busy) || generation.busy === true
      const poses = props.sheet?.poses || ['idle']
      const sequence = previewSequence.filter((item, i) => i < 6 || poses.includes(item.state))
      const previewStep = sequence[previewIndex] || sequence[0]
      const playing = props.motion !== false
      const hasSaved = props.choices?.some(item => item.key === 'saved')

      React.useEffect(() => {
        if (!previewing || !playing) return undefined
        const timer = setInterval(() => {
          setPreviewIndex((index) => (index + 1) % sequence.length)
        }, 1850)
        return () => clearInterval(timer)
      }, [previewing, playing, sequence.length])

      async function run(path, body, workingLabel, successLabel) {
        setBusy(workingLabel)
        setError('')
        setNotice('')
        try {
          const response = await fetch(path, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          const payload = await readJson(response)
          if (!response.ok) {
            setError((payload && payload.error) || '这次请求没有成功，请稍后重试')
            return
          }
          setNotice(successLabel)
          if (props.onUpdated) props.onUpdated(payload)
        } catch {
          setError('无法连接本地 DSH 服务')
        } finally {
          setBusy('')
        }
      }

      function generate(event) {
        event.preventDefault()
        if (!ready || locked || missingKey) return
        run(
          '/api/agent-pet/generate',
          { name: trimmedName, description: trimmedDescription, style },
          '正在绘制…',
          '新宠物已经上线',
        )
      }

      function restore() {
        if (locked || !window.confirm('要删除上次导入或生成的形象，并恢复默认宠物吗？')) return
        run('/api/agent-pet/reset', {}, '正在恢复…', '已经恢复默认宠物')
      }

      // 导出提示词：不需要 API Key、不产生费用，拿去任何生图 AI 都能用。
      async function exportPrompt() {
        if (!ready) return
        setError('')
        setNotice('')
        try {
          const response = await fetch('/api/agent-pet/prompt', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: trimmedName, description: trimmedDescription, style }),
          })
          const payload = await readJson(response)
          if (!response.ok) {
            setError((payload && payload.error) || '无法生成提示词')
            return
          }
          setExported(payload)
        } catch {
          setError('无法连接本地 DSH 服务')
        }
      }

      async function copyPrompt() {
        if (!exported) return
        try {
          await navigator.clipboard.writeText(exported.prompt)
          setNotice('提示词已复制')
        } catch {
          setError('复制失败，请手动选中文本复制')
        }
      }

      async function importSheet(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file || locked) return
        if (!ready) {
          setError('请先填好名字和外观描述，导入的形象也要有这些信息')
          return
        }
        if (file.size > 12 * 1024 * 1024) {
          setError('图片超过 12 MB，请先压缩')
          return
        }
        setBusy('正在识别…')
        setError('')
        setNotice('')
        try {
          const file_ = await readPng(file)
          // 用户不需要知道什么是网格：从图里的透明间隔自己数出来。
          const detected = manualGrid ? { ...manualGrid, confident: true } : await detectGrid(file_.dataUrl).catch(() => ({ confident: false }))
          const grid = detected.confident
            ? { columns: detected.columns, rows: detected.rows }
            : DEFAULT_GRID
          const kind = grid.rows === DEFAULT_GRID.rows && grid.columns > 1 ? 'frames' : undefined

          setBusy('正在导入…')
          const response = await fetch('/api/agent-pet/import', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              name: trimmedName,
              description: trimmedDescription,
              style,
              image: file_.base64,
              sheet: { columns: grid.columns, rows: grid.rows, ...(kind ? { kind } : {}) },
            }),
          })
          const payload = await readJson(response)
          if (!response.ok) {
            setError((payload && payload.error) || '导入失败')
            return
          }
          setNotice(describeImport(grid, detected))
          if (props.onUpdated) props.onUpdated(payload)
        } catch (failure) {
          setError(failure && failure.message ? failure.message : '导入失败')
        } finally {
          setBusy('')
        }
      }

      return React.createElement('form', {
        className: 'agentPetStudio__form',
        onSubmit: generate,
      },
      React.createElement('div', {
        className: 'agentPetStudio__choices', role: 'group', 'aria-label': '选择宠物',
      }, props.choices?.map(item => React.createElement('button', {
        key: item.key, type: 'button', disabled: locked,
        'aria-pressed': item.active,
        onClick: () => {
          if (item.active || locked) return
          run('/api/agent-pet/select', { key: item.key }, '切换中…', '已切换形象')
        },
      }, item.label))),
      props.revision?.startsWith('yorkie-auto-')
        ? React.createElement(GamePicker, { playing, onPlay: props.onPlay })
        : null,
      React.createElement('div', { className: 'agentPetStudio__preview' },
        React.createElement('div', { className: 'agentPetStudio__live' },
          React.createElement('div', {
            className: `agentPetStudio__liveStage agentPet--${stateClass[previewStep.state] || 'idle'}`,
          }, React.createElement('div', {
            className: 'agentPet__body',
            role: 'img',
            'aria-label': `${props.petName || 'Momo'}，${previewStep.label}`,
            style: spriteStyle(props.sheet, previewStep.state, props.revision, /^yorkie-(duo|auto)-/.test(props.revision) ? 88 : 106, playing),
          },
          React.createElement('span', { className: 'agentPet__spark agentPet__spark--one' }, '✦'),
          React.createElement('span', { className: 'agentPet__spark agentPet__spark--two' }, '·'),
          previewStep.state === 'running_tool'
            ? React.createElement('span', { className: 'agentPet__tool' }, '⚙')
            : null)),
          React.createElement('div', { className: 'agentPetStudio__liveCopy' },
            React.createElement('strong', null, `动作预演：${previewStep.label}`),
            React.createElement('span', null, '点下方动作可单独预览。'),
            React.createElement('button', {
              type: 'button', className: 'agentPetStudio__previewButton', disabled: !playing,
              onClick: () => {
                setPreviewIndex(0)
                setPreviewing(!previewing)
              },
            }, !playing ? '动画已关闭' : previewing ? '停止预演' : '播放动作预演'))),
        React.createElement('div', {
          className: 'agentPetStudio__frames',
          role: 'group', 'aria-label': '单独预览动作',
        }, sequence.map((step, i) => React.createElement('button', {
          type: 'button', key: step.state, title: step.label,
          'aria-pressed': previewStep.state === step.state,
          onClick: () => { setPreviewing(false); setPreviewIndex(i) },
        }, React.createElement('span', {
          'aria-hidden': true, style: spriteStyle(props.sheet, step.state, props.revision, 40, false),
        }), step.label))),
        React.createElement('span', { className: 'agentPetStudio__previewNote' },
          busy || (generation.busy ? '正在绘制…' : `当前：${props.petName || 'Momo'}`))),

      error ? React.createElement('p', { className: 'agentPetStudio__error', role: 'alert' }, error) : null,
      notice ? React.createElement('p', { className: 'agentPetStudio__notice', role: 'status' }, notice) : null,
      React.createElement('details', { className: 'agentPetStudio__custom' },
      React.createElement('summary', null, '导入或绘制其他形象'),
      missingKey
        ? React.createElement('p', { className: 'agentPetStudio__hint' },
          `仅在线绘制需要配置 ${generation.credentialRef || 'OPENAI_API_KEY'}。内置形象和 PNG 导入可直接使用。`)
        : null,

      React.createElement('label', { className: 'agentPetStudio__field' },
        React.createElement('span', null, '自定义形象名称'),
        React.createElement('input', {
          type: 'text', value: name, maxLength: MAX_NAME_LENGTH, disabled: locked,
          placeholder: 'Momo', onChange: (event) => setName(event.target.value),
        })),

      React.createElement('label', { className: 'agentPetStudio__field' },
        React.createElement('span', null, `外观描述（${trimmedDescription.length}/${MAX_DESCRIPTION_LENGTH}）`),
        React.createElement('textarea', {
          value: description, rows: 4, maxLength: MAX_DESCRIPTION_LENGTH, disabled: locked,
          placeholder: '一只圆滚滚的云朵小猫，浅紫色绒毛，尾巴尖是星星',
          onChange: (event) => setDescription(event.target.value),
        })),

      React.createElement('label', { className: 'agentPetStudio__field' },
        React.createElement('span', null, '画风'),
        React.createElement('select', {
          value: style, disabled: locked, onChange: (event) => setStyle(event.target.value),
        }, styles.map((value) => React.createElement('option', { key: value, value }, styleLabels[value] || value)))),



      React.createElement('p', { className: 'agentPetStudio__meta' },
        `绘制会生成一张逐帧动画精灵表：八个状态，每个状态六帧。调用 ${generation.model || '图片模型'}，可能产生服务商费用；每次只能生成一只。`),

      React.createElement('div', { className: 'agentPetStudio__actions' },
        hasSaved ? React.createElement('button', {
          type: 'button', className: 'agentPetStudio__ghost', onClick: restore, disabled: locked,
        }, '删除自定义形象') : null,
        React.createElement('button', {
          type: 'submit', className: 'agentPetStudio__primary', disabled: locked || !ready || missingKey,
        }, locked ? busy || '正在绘制…' : '开始绘制')),

      // 设置页空间充足，这条路径直接摊开；弹窗里才折叠。
      React.createElement(props.expanded ? 'section' : 'details', { className: 'agentPetStudio__external' },
        React.createElement(props.expanded ? 'h4' : 'summary', null, '用别的 AI 生成（不需要 API Key）'),
        React.createElement('p', { className: 'agentPetStudio__meta' },
          '复制提示词，拿到任意生图 AI 里生成一张透明背景的精灵表，再把 PNG 导回来。'),


        React.createElement('div', { className: 'agentPetStudio__actions' },
          React.createElement('button', {
            type: 'button', className: 'agentPetStudio__ghost', onClick: exportPrompt, disabled: !ready,
          }, '生成提示词'),
          React.createElement('button', {
            type: 'button', className: 'agentPetStudio__upload', disabled: locked,
            onClick: () => fileInput.current && fileInput.current.click(),
          }, '⬆ 上传精灵表 PNG'),
          React.createElement('input', {
            ref: fileInput, type: 'file', accept: 'image/png', hidden: true, onChange: importSheet,
          })),

        exported ? React.createElement('div', { className: 'agentPetStudio__exported' },
          React.createElement('textarea', { readOnly: true, rows: 8, value: exported.prompt }),
          React.createElement('div', { className: 'agentPetStudio__actions' },
            React.createElement('button', {
              type: 'button', className: 'agentPetStudio__ghost', onClick: copyPrompt,
            }, '复制提示词')),
          React.createElement('ul', null,
            (exported.layout && Array.isArray(exported.layout.notes) ? exported.layout.notes : [])
              .map((note, index) => React.createElement('li', { key: index }, note))),
          React.createElement('p', { className: 'agentPetStudio__meta' },
            `状态顺序：${(exported.layout && exported.layout.poses ? exported.layout.poses : []).join(' → ')}`))
          : null,

        // 网格默认自动识别。这里只给识别错了的人一条退路，正常用户不用展开。
        React.createElement('details', { className: 'agentPetStudio__manual' },
          React.createElement('summary', null, '识别错了？手动指定'),
          React.createElement('p', { className: 'agentPetStudio__meta' },
            '导入时会从图片的透明间隔里数出有几行几列。只有那张图没有透明背景、'
            + '或者格子之间挨得太紧时才需要手动填。'),
          React.createElement('div', { className: 'agentPetStudio__gridRow' },
            React.createElement('label', null, '每个状态几帧',
              React.createElement('input', {
                type: 'number', min: 1, max: 12, disabled: locked,
                value: manualGrid ? manualGrid.columns : DEFAULT_GRID.columns,
                onChange: (event) => setManualGrid({
                  columns: Number(event.target.value) || 1,
                  rows: manualGrid ? manualGrid.rows : DEFAULT_GRID.rows,
                }),
              })),
            React.createElement('label', null, '几个状态',
              React.createElement('input', {
                type: 'number', min: 1, max: 12, disabled: locked,
                value: manualGrid ? manualGrid.rows : DEFAULT_GRID.rows,
                onChange: (event) => setManualGrid({
                  columns: manualGrid ? manualGrid.columns : DEFAULT_GRID.columns,
                  rows: Number(event.target.value) || 1,
                }),
              })),
            manualGrid
              ? React.createElement('button', {
                type: 'button', className: 'agentPetStudio__ghost', onClick: () => setManualGrid(null),
              }, '回到自动识别')
              : React.createElement('span', null, '改了就按你填的来'))))))
    }

    // 悬停宠物点 🎨 打开的弹窗；内容与设置页那份完全相同。
    function PetStudio(props) {
      const card = React.useRef(null)
      const onClose = props.onClose

      React.useEffect(() => {
        function onKeyDown(event) {
          if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        const field = card.current && card.current.querySelector('.agentPetStudio__close')
        if (field) field.focus()
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      return React.createElement('div', {
        className: 'agentPetStudio',
        onPointerDown: (event) => { if (event.target === event.currentTarget) onClose() },
      },
      React.createElement('div', {
        className: 'agentPetStudio__card',
        ref: card,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '宠物工作室',
      },
      React.createElement('header', { className: 'agentPetStudio__head' },
        React.createElement('h2', null, '宠物工作室'),
        React.createElement('button', {
          type: 'button', className: 'agentPetStudio__close', onClick: onClose,
          'aria-label': '关闭工作室', title: '关闭工作室',
        }, '×')),
      React.createElement(PetStudioForm, { ...props, key: props.revision })))
    }

    /** 读一次状态，并在每次写入偏好后刷新。设置页和悬浮层各自持有一份。 */
    function usePetData(pollMs) {
      const dataState = React.useState(null)
      const data = dataState[0]
      const setData = dataState[1]
      const refreshRef = React.useRef(null)

      React.useEffect(() => {
        let active = true
        async function refresh() {
          try {
            const response = await fetch('/api/agent-pet', { cache: 'no-store' })
            const next = await response.json()
            if (active && response.ok) setData(next)
          } catch {
            if (active) setData(null)
          }
        }
        refreshRef.current = refresh
        refresh()
        const timer = pollMs ? setInterval(refresh, pollMs) : undefined
        return () => {
          active = false
          refreshRef.current = null
          if (timer) clearInterval(timer)
        }
      }, [pollMs])

      return { data, setData, refresh: () => refreshRef.current && refreshRef.current() }
    }

    async function writePrefs(patch) {
      const response = await fetch('/api/agent-pet/prefs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const payload = await readJson(response)
      return response.ok && payload ? payload.prefs : undefined
    }

    /** 设置页里的宠物分区：形象工作室 + 外观开关。 */
    function PetSettings() {
      const store = usePetData(0)
      const data = store.data
      const prefs = (data && data.prefs) || {}
      const savingState = React.useState(false)
      const saving = savingState[0]
      const setSaving = savingState[1]

      async function toggle(patch) {
        setSaving(true)
        const next = await writePrefs(patch)
        if (next) store.setData((previous) => (previous ? { ...previous, prefs: next } : previous))
        setSaving(false)
      }

      function switchRow(field, label, hint) {
        const checked = prefs[field] !== false
        return React.createElement('label', { className: 'agentPetSettings__row', key: field },
          React.createElement('span', null,
            React.createElement('strong', null, label),
            hint ? React.createElement('small', null, hint) : null),
          React.createElement('input', {
            type: 'checkbox',
            checked,
            disabled: saving || !data,
            onChange: (event) => toggle({ [field]: event.target.checked }),
          }))
      }

      return React.createElement('div', { className: 'agentPetSettings' },
        React.createElement('section', null,
          React.createElement('h3', null, '形象'),
          React.createElement('p', { className: 'agentPetSettings__lead' },
            '选择形象后自动保存。空闲时点一下小狗，它会抬爪问好。'),
          data
            ? React.createElement(PetStudioForm, {
              key: data.pet?.revision, choices: data.choices, motion: prefs.animations,
              generation: data.generation,
              petName: data.pet && data.pet.name,
              petDescription: data.pet && data.pet.description,
              petStyle: data.pet && data.pet.style,
              sheet: data.pet && data.pet.sheet,
              revision: data.pet && data.pet.revision,
              expanded: true,
              onUpdated: () => store.refresh(),
            })
            : React.createElement('p', { className: 'agentPetSettings__lead' }, '正在连接宠物服务…')),

        React.createElement('section', null,
          React.createElement('h3', null, '外观'),
          switchRow('showBubble', '显示气泡', '宠物头顶那句状态文案'),
          switchRow('animations', '播放动画', '关掉后宠物只换姿势，不做位移动效'),
          switchRow('hidden', '隐藏宠物', '隐藏后右下角会留一个 🐾 按钮'),
          React.createElement('div', { className: 'agentPetSettings__row' },
            React.createElement('span', null,
              React.createElement('strong', null, '位置'),
              React.createElement('small', null,
                data && data.prefs ? `距右 ${prefs.right}px，距底 ${prefs.bottom}px` : '—')),
            React.createElement('button', {
              type: 'button', className: 'agentPetStudio__ghost',
              disabled: saving || !data,
              onClick: () => toggle({ reset: true }),
            }, '恢复默认位置'))))
    }

    // A single, deterministic timeline drives the live pet, the picker and
    // preview.html. The two coats always have distinct roles and hit targets.
    const games = {
      highFive: { title: '月饼击掌', label: '月饼，击个掌！', ms: 5000, guest: 'yellow' },
      flutter:  { title: '月饼追蝶', label: '月饼，鼻子上有只蝴蝶！', ms: 4000, guest: 'yellow' },
      rally:    { title: '布丁接球', label: '布丁，接好啦！', ms: 5000, guest: 'blue' },
      encore:   { title: '布丁应援', label: '布丁，跟着节拍跳！', ms: 4000, guest: 'blue' },
      snuggle:  { title: '双犬亲亲', label: '一边一个，啵！', ms: 6000, guest: 'both' },
      fireworks: { title: '烟花大会', label: '看！爱心烟花！', ms: 6400 },
      christmas: { title: '圣诞礼物', label: '一起点亮圣诞树！', ms: 6200 },
      meteor:  { title: '彩虹流星', label: '接住一颗星星！', ms: 4900 },
      spring:  { title: '蝴蝶花雨', label: '鼻子好痒，阿嚏！', ms: 4800 },
      snow:    { title: '堆雪人', label: '再加一顶帽子！', ms: 5300 },
      magic:   { title: '缩小魔法', label: '变小啦！', ms: 5200 },
      party:   { title: '彩纸派对', label: '一起跳起来！', ms: 4600 },
      kiss:    { title: '贴贴亲亲', label: '啵！', ms: 3800 },
      boop:    { title: '扑扑拍爪', label: '摸到你啦！', ms: 4200 },
      tug:     { title: '绳结拔河', label: '再拉一下！', ms: 4800 },
      duck:    { title: '抢小黄鸭', label: '嘎！轮到我啦', ms: 4600 },
      rumble:  { title: '滚成一团', label: '谁的爪爪？', ms: 4100 },
      bubbles: { title: '戳泡泡', label: '噗！', ms: 4400 },
      milk:    { title: '一起喝奶', label: '咕嘟咕嘟…', ms: 4700 },
      cuddle:  { title: '靠靠睡觉', label: '挤一挤，一起睡…', ms: 5400 },
      poop:    { title: '月饼偷吃 💩', label: '咦？月饼你在吃什么！', ms: 4400 },
    }
    const clamp01 = x => Math.min(1, Math.max(0, x))
    const smooth = x => { const v = clamp01(x); return v * v * (3 - 2 * v) }
    const hop = x => 4 * clamp01(x) * (1 - clamp01(x))
    const tau = 2 * Math.PI
    const headSize = .44

    // Reuse one burst renderer for the full show, paw taps and completed tasks.
    // All motion depends on scene time, so pausing never spawns extra particles.
    const fireworks = [
      // launch time, x, y, radius, palette, shape
      [0, 150, 44, 38, 0], [820, 44, 36, 28, 1], [1230, 256, 35, 27, 2],
      [1940, 150, 46, 40, 1, 'heart'], [2860, 39, 40, 30, 3],
      [3100, 261, 40, 30, 0], [3620, 150, 42, 36, 2],
      [4260, 53, 32, 26, 1], [4420, 247, 32, 26, 3],
      [4610, 150, 47, 41, 1, 'heart'],
    ]
    const colors = [
      ['#f58420', '#ffcf4b', '#fff3ab'], ['#d73980', '#ff72ad', '#ffe3b1'],
      ['#1978c9', '#4ce5ea', '#d8fffd'], ['#754ae6', '#bd95ff', '#ffecff'],
    ]
    function glow(g, x, y, r, tint) {
      const halo = g.createRadialGradient(x, y, 0, x, y, r)
      halo.addColorStop(0, tint + 'aa')
      halo.addColorStop(.55, tint + '42')
      halo.addColorStop(1, tint + '00')
      g.fillStyle = halo
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    function skyBurst(g, time, [start, x, y, radius, palette, shape]) {
      const age = time - start
      if (age < 0 || age >= 1650) return
      const [rim, tint, core] = colors[palette]
      g.save()
      g.lineCap = 'round'
      const line = (ax, ay, bx, by, width, color) => {
        g.strokeStyle = color
        g.lineWidth = width
        g.beginPath()
        g.moveTo(ax, ay)
        g.lineTo(bx, by)
        g.stroke()
      }
      if (age < 430) {
        const h = 1 - (1 - age / 430) ** 1.7
        for (let k = 8; k >= 0; k--) {
          const v = h - k * .034
          if (v <= 0) continue
          const sx = x + Math.sin(v * Math.PI) * 7
          const sy = y + (1 - v) * 81
          line(sx, sy, sx, sy + 1, 4 - .4 * k, rim)
          line(sx, sy, sx, sy + 1, 2.3 - .23 * k, core)
        }
        glow(g, x + 7 * Math.sin(h * Math.PI), y + 81 * (1 - h), 7, tint)
      } else {
        const u = (age - 430) / 1220
        const spread = v => 1 - Math.pow(1 - v, 3.4)
        const now = spread(u), tail = spread(Math.max(0, u - .18))
        const heart = shape === 'heart', count = heart ? 38 : 26
        const fall = 18 * u * u
        g.globalAlpha = 1 - smooth((u - .55) / .45)
        glow(g, x, y + fall, 12 + (radius - 10) * now, tint)
        for (let j = 0; j < count; j++) {
          const angle = j * tau / count
          const a = Math.sin(angle), b = Math.cos(angle)
          const len = radius * (heart || j % 2 === 0 ? 1 : .6 + .14 * Math.sin(j * 5))
          const dx = len * (heart ? a ** 3 : a)
          const dy = len * (heart ? -(13 * b - 5 * Math.cos(2 * angle) -
            2 * Math.cos(3 * angle) - Math.cos(4 * angle)) / 16 : -b)
          const px = x + dx * now, py = y + dy * now + fall
          const tx = x + dx * tail, ty = y + dy * tail + .64 * fall
          const flicker = 1.9 + .55 * Math.sin(j * 7 + 19 * u)
          const c = j % 3 === 0 ? core : tint
          if (!heart) {
            // Fan out into two rings of sparks with smaller after-trails.
            const [edge, bright] = colors[(palette + (j % 2 ? 3 : 1)) % colors.length]
            const inner = now * (.25 + .12 * Math.sin(37 * j))
            const sx = x + dx * inner, sy = y + dy * inner + fall
            line(sx, sy, tx, ty, 1.05, j % 2 ? tint : rim)
            line(sx, sy, sx, sy + .3, 2.5, edge)
            line(sx, sy, sx, sy + .3, 1.3, bright)
            if (u > .18) {
              const dist = .75 * now
              const qx = x + (dx * .96 + dy * .16) * dist
              const qy = y + (dy * .96 - dx * .16) * dist + fall * 1.2
              line(qx, qy, qx, qy + .2, flicker, edge)
            }
          }
          line(tx, ty, px, py, flicker + 1, rim)
          line(tx, ty, px, py, flicker * .82, c)
          if (j % 4 === 0 && u > .13) {
            line(px, py - flicker, px, py + flicker, 1.3, core)
            line(px - flicker, py, px + flicker, py, 1.3, core)
          }
        }
        if (!heart) {
          g.save()
          g.translate(x, y + fall)
          g.rotate(.6 * u)
          g.scale(now, now)
          const sparkle = new Path2D('M0 -9 Q1 -1 8 0 Q1 1 0 9 Q-1 1 -8 0 Q-1 -1 0 -9Z')
          g.fillStyle = core
          g.fill(sparkle)
          g.strokeStyle = rim
          g.lineWidth = 1.2
          g.stroke(sparkle)
          g.restore()
        }
        if (heart && u > .14) {
          g.save()
          g.translate(x, y + fall)
          g.scale(now, now)
          const icon = new Path2D('M0 10 C-23 -5 -5 -16 0 -6 C5 -16 23 -5 0 10Z')
          g.fillStyle = tint
          g.fill(icon)
          g.lineWidth = 1.7
          g.strokeStyle = core
          g.stroke(icon)
          g.restore()
        }
      }
      g.restore()
    }

    function starFlight(t) {
      const [start, span, x, y, dx, dy, height] =
        t < .31 ? [.02, .29, 264, 54, -134, 16, 32]
        : t < .56 ? [.31, .25, 130, 70, 40, 0, 40]
        : [.56, .21, 170, 70, -20, 21, 40]
      const u = clamp01((t - start) / span)
      return { x: x + dx * u, y: y + dy * u - height * hop(u) }
    }

    const chapters = Object.keys(games).filter(key => games[key].guest)
    const story = { title: '连播小剧场', ms: chapters.reduce((n, key) => n + games[key].ms, 0) }
    const choices = { story, ...games }

    // The video, picker and live overlay sample this same story in milliseconds.
    function guestStory(time, round = 0) {
      for (const key of chapters) {
        const length = games[key].ms
        if (time < length || key === chapters.at(-1)) return interaction(key, Math.min(time, length), round)
        time -= length
      }
    }

    function playWithGuest(scene, time, fx, burst) {
      const { name, p, actors } = scene
      const duo = name === 'snuggle'
      const beat = (a, b) => smooth((p - a) / (b - a))
      const hold = (a, b, c, d) => beat(a, b) - beat(c, d)
      const pulse = (t, r) => hop((p - t + r) / (2 * r))
      const wave = Math.sin(time * .0033)
      const mix = (a, b, u) => a + (b - a) * u
      const girl = scene.guest = {
        x: duo ? 150 : 92, front: duo, lean: 0, bob: .65 * wave, tilt: .156,
        smile: false, blink: pulse(.185, .018) + pulse(.715, .016) > .5,
        hand: { x: 114, y: 113, kind: 'lap', angle: .6 },
      }
      if (duo) {
        // Solve the reach of each dog in stage coordinates, working backwards
        // from the tongue tip in profile cell 6 and the cheek in the portrait.
        const settle = beat(.18, .53)
        const first = hold(.395, .53, .595, .70)
        const last = beat(.705, .852)
        const kiss = first + last
        girl.bob += 8.2 * settle + 1.1 * kiss
        girl.smile = kiss > .58 || p > .65
        girl.tilt = .044 * (1 - settle) * Math.sin(p * tau * 1.5)
        girl.fold = settle
        for (const [i, dog] of actors.entries()) {
          const side = -dog.dir
          const approach = beat(.085 + i * .055, .44 + i * .018)
          dog.scale = .79
          dog.face = kiss > .58 ? 6 : 5
          dog.turn = -.14 - .36 * approach - .036 * kiss
          const c = Math.cos(dog.turn), s = Math.sin(dog.turn)
          const d = dog.scale * headSize
          const tx = d * (106 * c - 39 * s)
          const ty = d * (106 * s + 39 * c)
          const cheek = { x: 150 + side * 14.5, y: 67.2 + girl.bob }
          const gap = 5.2 * (1 - kiss)
          const nose = cheek.x + side * (tx + gap)
          const neck = 8 * approach + 1.1 * kiss
          dog.x = mix(150 + side * 89, nose + side * neck * dog.scale, approach)
          dog.step = Math.sin(approach * tau * 1.5)
          dog.lift = 1.8 * dog.step ** 2
          dog.paws = [.12 * approach, .82 * approach + .13 * kiss]
          dog.reach = 32
          dog.hx = dog.x + dog.dir * neck
          dog.hy = mix(79 + wave, 135 + (cheek.y - ty - 135) / dog.scale, approach)
          dog.jaw = { x: dog.x - side * (neck * dog.scale + tx),
            y: 135 - dog.lift + (dog.hy + dog.lift - 135) * dog.scale + ty }
          dog.cheek = cheek
          for (const start of [.49, .815]) {
            const u = (p - start) / .202
            fx('heart', 150 + side * (40 + 15 * u), 54 - 36 * u, .94 * hop(u), side * .21)
            fx('heart', 150 + side * (58 + 9 * u), 57 - 25 * u, .49 * hop((u - .19) / .94), side * -.24)
          }
        }
        return
      }

      const dog = actors[0]
      const hand = girl.hand
      dog.dir = -1
      dog.scale = .856
      dog.x = 211
      dog.turn = -.07 + .035 * wave
      dog.face = 5
      const liftHand = (x, y, angle, weight, kind) => {
        hand.x = mix(114, x, weight)
        hand.y = mix(113, y, weight)
        hand.angle = mix(.6, angle, weight)
        if (weight > .35) hand.kind = kind
      }
      if (name === 'highFive') {
        const reach = hold(.09, .275, .707, .88)
        const tap = hold(.264, .35, .415, .49) + hold(.515, .61, .684, .776)
        const lift = pulse(.354, .105) + pulse(.614, .108)
        const lean = hold(.12, .315, .692, .856)
        girl.lean = 10.3 * lean
        girl.tilt = .156 + .058 * lean - .05 * lift
        girl.smile = (p > .37 && p < .455) || (p > .63 && p < .833)
        dog.x -= 18 * lean
        dog.reach = 39
        dog.paws[1] = tap
        dog.step = Math.sin(lean * tau)
        dog.lift = 5.4 * lift + 1.5 * dog.step ** 2
        dog.face = tap > .7 || p > .89 ? 1 : 0
        dog.turn += .155 * tap
        liftHand(147 + 4.6 * tap, 92 - 2.5 * lift, -.99, reach, 'palm')
        for (const t of [.347, .604]) {
          burst('star', 155, 83, (p - t) / .131, 5)
          fx('heart', dog.x + 19, 37 - (p - t) * 122, .72 * hop((p - t) / .18))
        }
      } else if (name === 'flutter') {
        const extend = hold(.02, .16, .36, .585)
        const tickle = hold(.48, .614, .717, .817)
        const sneeze = pulse(.784, .056)
        girl.lean = 6 * extend + 4 * tickle
        girl.tilt = .156 - .176 * pulse(.37, .185) + .09 * tickle
        girl.smile = p > .79 && p < .952
        liftHand(145, 92, -.48, extend, 'point')
        dog.dip = -6 * tickle + 8 * sneeze
        dog.turn = -.18 * tickle + .16 * sneeze - .1 * pulse(.37, .18)
        dog.lift = 6 * pulse(.838, .063)
        const fly = beat(.187, .613)
        const escape = beat(.733, 1)
        const x = mix(153, dog.x - 38.7, fly) + 12 * Math.sin(tau * fly) + 66 * escape
        const y = mix(80, 74.5, fly) - 46 * hop(fly) - 54 * escape
        girl.butterfly = { x, y, size: hold(.104, .175, .94, 1), wings: .3 + .7 * Math.abs(Math.sin(time * .013)) }
        burst('heart', dog.x - 28, 68, (p - .745) / .226, 4)
      } else if (name === 'rally') {
        const release = .225, hit = .48, caught = .78
        const reach = hold(.064, release, caught, .95)
        const push = pulse(release, .12) + pulse(caught, .12)
        girl.lean = 7.1 * reach
        girl.tilt = .164 - .226 * (pulse(.34, .13) + pulse(.62, .154))
        girl.smile = p > .806 && p < .94
        liftHand(137 + 6 * push, 98 - 11 * push, -.14, reach, 'cup')
        const jump = pulse(hit, .088)
        dog.lift = 12 * jump
        dog.paws[1] = hold(.364, .464, .507, .607)
        dog.reach = 39
        dog.turn = -.093 - .18 * jump
        dog.face = jump > .69 || p > .87 ? 1 : 0
        const side = p <= hit ? clamp01((p - release) / (hit - release)) : clamp01((caught - p) / (caught - hit))
        const flying = p >= release && p <= caught
        girl.ball = {
          x: mix(flying ? 146 : hand.x + 3, dog.x - 39 * dog.scale, side),
          y: mix(flying ? 77 : hand.y - 10, 69, side) - (p <= hit ? 40 : 35) * hop(side),
          spin: (p <= hit ? side : 2 - side) * tau * 1.15,
        }
        burst('star', dog.x - 31, 72, (p - hit) / .139, 5)
      } else if (name === 'encore') {
        const ready = hold(.017, .174, .824, .977)
        const wave = Math.sin(tau * 3 * p)
        girl.lean = (3 + 1.9 * wave) * ready
        girl.tilt = .147 + .074 * wave
        girl.smile = p > .683 && p < .862
        liftHand(137 + 3 * wave, 89 + 8 * wave, -.16, ready, 'grip')
        girl.light = { size: ready, angle: .36 + .357 * wave }
        dog.face = wave < -.31 ? 1 : 0
        dog.lift = 10 * hop((p * 3 + .7) % 1) * ready
        dog.turn = .105 * wave
        dog.paws = [(.54 - .4 * wave) * ready, (.54 + .4 * wave) * ready]
        for (let j = 0; j < 3; j++) {
          const u = (p - .138 - j * .28) / .264
          fx('heart', dog.x + 13 * Math.cos(u * Math.PI), 47 - 32 * u, hop(u) * .86, .2)
        }
      }
      dog.hx = dog.x
      dog.hy = 79 - dog.lift + dog.dip + wave
      const sideView = dog.face === 5
      dog.jaw = { x: dog.x - (sideView ? 36 : 0) * dog.scale,
        y: 135 - dog.lift + (dog.hy + dog.lift - 116) * dog.scale }
    }


    function interaction(name, time, round = 0) {
      if (name === 'story') return guestStory(time, round)
      const spec = games[name]
      const p = clamp01(time / spec.ms)
      const beat = (start, end) => smooth((p - start) / (end - start))
      const windowed = (a, b, c, d) => beat(a, b) - beat(c, d)
      const active = windowed(0, .13, .87, 1)
      const scene = { name, round, p, active, delay: 33, label: spec.label, actors: [], effects: [] }
      const pulse = k => Math.sin(tau * p * k)
      const fx = (kind, x, y, size, angle = 0) => {
        if (size > .01) scene.effects.push({ kind, x, y, size, angle })
      }
      const burst = (kind, x, y, u, n = 5) => {
        if (u <= 0 || u >= 1) return
        for (let j = 0; j < n; j++) {
          const a = (j / (n - 1) - .5) * 2.8
          const r = 7 + (j % 2 ? 23 : 35) * u
          fx(kind, x + Math.sin(a) * r, y - Math.cos(a) * r + 8 * u ** 2,
            (j % 2 ? .58 : .8) * hop(u), a + u)
        }
      }

      for (const [i, id] of ['blue', 'yellow'].entries()) {
        if (spec.guest && spec.guest !== 'both' && id !== spec.guest) continue
        const blue = id === 'blue', dir = blue ? 1 : -1
        const wave = Math.sin(time * .008 + i * 2)
        const dog = {
          id, dir, x: 150 - dir * 57, lift: 0, lean: 0, dip: 0, turn: .035 * wave,
          face: 0, paws: [0, 0], scale: 1, wag: Math.sin(time * .022 + i * 1.7),
        }
        scene.actors.push(dog)
        if (spec.guest) continue
        switch (name) {
          case 'fireworks': {
            // Follow each bloom, then applaud the finale.
            const look = windowed(.04, .14, .72, .81)
            const clap = windowed(.7, .81, .91, 1)
            dog.x -= dir * 21 * active
            dog.face = look > .45 ? 5 : clap > .3 ? 1 : 3
            dog.turn = (-.46 + .085 * wave) * look
            dog.dip = 6 * look
            dog.paws = [.88 * clap, Math.max(.56 * look, .94 * clap)]
            dog.lift = 12 * hop((p - .77 - i * .025) / .17)
            dog.lean = look * (3 + 2.5 * pulse(3))
            if (blue) scene.sky = time
            break
          }
          case 'meteor': {
            // A star bounces between raised paws, then settles in the middle.
            const catchIt = windowed(.68, .78, .88, .99)
            const hit = hop((p - .22 - i * .25) / .18)
            dog.x += dir * 7 * catchIt
            dog.face = hit > .56 || catchIt > .6 ? 1 : 3
            dog.lift = hit * 15
            dog.turn = -.13 * active + .26 * hit
            dog.paws[1] = Math.max(hit, catchIt)
            dog.reach = 37
            const x = dog.x + dir * 37
            burst('star', x, 67, (p - .3 - i * .25) / .16, 4)
            if (blue) scene.star = starFlight(p)
            break
          }
          case 'spring': {
            const sneeze = hop((p - .51) / .16)
            const tickled = windowed(.31, .44, .57, .68)
            dog.turn = blue ? -.13 * wave : -.16 * tickled + .24 * sneeze
            dog.face = blue ? p > .56 ? 1 : 0 : sneeze > .16 ? 2 : tickled > .6 ? 3 : 0
            dog.lean = blue ? 3 * active : 7 * sneeze
            dog.dip = blue ? 0 : 13 * sneeze - 5 * tickled
            dog.lift = blue ? 12 * hop((p - .63) / .22) : 5 * hop((p - .45) / .13)
            dog.paws[1] = blue ? windowed(.57, .68, .8, .94) : .68 * tickled
            if (!blue) burst('star', 181, 84, (p - .56) / .18, 4)
            break
          }
          case 'snow': {
            const push = windowed(.1, .37, .46, .64)
            dog.x -= dir * 16 * active * (1 - push)
            dog.face = p < .49 ? 5 : p < .62 ? 3 : 1
            dog.dip = 12 * push
            dog.turn = .19 * push
            dog.lift = 12 * hop((p - .52 - .06 * i) / .18)
            dog.paws[1] = .5 * push + .77 * windowed(.61, .71, .79, .93)
            if (blue) {
              scene.snowman = { roll: beat(.07, .39), pop: beat(.42, .55), scarf: beat(.51, .63) }
              burst('star', 150, 77, (p - .5) / .24, 6)
            }
            break
          }
          case 'party': {
            const beatTime = p * 4 + .25 * i
            const jump = hop((beatTime % 1) / .74) * active
            dog.face = jump > .33 ? 1 : 0
            dog.paws = [active * .58, jump]
            dog.lift = 11 * jump
            dog.turn = .11 * dir * pulse(2)
            dog.lean = 5 * pulse(2)
            dog.party = active
            break
          }
          case 'magic': {
            // Two spells: the wand changes paws and the other dog shrinks.
            const u = (2 * p) % 1, casts = p < .5 ? blue : !blue
            const cast = smooth(u / .18) - smooth((u - .76) / .22)
            const tiny = smooth((u - .23) / .18) - smooth((u - .69) / .2)
            dog.x -= dir * 7 * cast
            if (casts) {
              dog.paws[1] = cast
              dog.turn = .16 * cast
              dog.face = cast > .65 ? 1 : 0
              dog.wand = { size: cast, angle: .26 + .38 * Math.sin(u * tau) }
            } else {
              dog.scale = 1 - .39 * tiny
              dog.lift = tiny * (14 + 6 * wave)
              dog.face = tiny > .01 ? 3 : 0
              dog.paws = [tiny, tiny]
              dog.turn = .18 * wave
              burst('star', dog.x, 84, (u - .18) / .29, 6)
              burst('heart', dog.x, 77, (u - .69) / .3, 4)
              scene.spell = { x: dog.x, strength: tiny, phase: u }
            }
            break
          }
          case 'christmas': {
            const open = beat(.24, .39), tree = beat(.34, .59)
            const reach = windowed(.12, .25, .32, .48)
            const cheer = windowed(.61, .71, .87, .97)
            dog.x -= dir * (17 * active - 13 * reach)
            dog.face = p < .28 ? 5 : p < .63 ? 3 : 1
            dog.turn = .19 * reach - .17 * tree * active
            dog.dip = 10 * reach
            dog.lift = 9 * hop((p - .32 - i * .025) / .13) + 12 * hop((p - .64 - i * .024) / .16)
            dog.paws = [.62 * cheer, .76 * reach + .95 * cheer]
            dog.christmas = active
            if (blue) {
              scene.gift = { open, tree, star: beat(.52, .68), lights: beat(.61, .76) }
              burst('star', 150, 90, (p - .3) / .22, 8)
              for (const s of [-1, 1]) fx('heart', 150 + s * 34, 60 - 31 * clamp01((p - .64) / .25),
                hop((p - .64) / .28), s * .16)
            }
            break
          }
          case 'kiss': {
            const near = windowed(.08, .31, .7, .91)
            const peck = windowed(.25, .31, .4, .48) + windowed(.49, .57, .69, .76)
            dog.x += dir * 7 * near
            dog.lean = (1 + 4 * peck) * near
            dog.dip = 3 * near
            dog.turn *= 1 - near
            dog.face = peck > .4 ? 6 : p > .08 && p < .87 ? 5 : p >= .87 ? 1 : 0
            dog.lift = 7 * hop((p - .08) / .22) + 8 * hop((p - .75 - i * .03) / .2)
            dog.paws[1] = .5 * near
            if (blue) for (const [start, dx] of [[.28, 0], [.34, -23], [.52, 18], [.58, -3]]) {
              const u = (p - start) / .37
              fx('heart', 150 + dx * u, 76 - 62 * u, hop(u) * (dx ? 1 : 1.5), dx * .012)
            }
            break
          }
          case 'boop': {
            // A play bow, two alternating taps, then a simultaneous high five.
            const k = Math.min(2.999, p * 3), u = k % 1
            const both = k >= 2, attacks = both || Math.floor(k) === i
            const strike = smooth((u - .16) / .26) - smooth((u - .48) / .37)
            const recoil = hop((u - .43) / .5)
            dog.x += dir * (attacks ? (both ? 11 : 26) * strike : -12 * recoil)
            dog.lift = attacks ? 17 * hop((u - .19) / .53) : 10 * recoil
            dog.dip = attacks ? 13 * hop(u / .23) : 3 * recoil
            dog.face = attacks ? (strike > .25 ? 1 : 0) : recoil > 0 ? 2 : 3
            dog.lean = attacks ? -5 * strike : -5 * recoil
            dog.turn = attacks ? .14 * strike : -.25 * recoil
            dog.paws[1] = attacks ? strike : 0
            dog.reach = both ? 38 : 37
            if (blue) burst('star', 150 + (both ? 0 : k < 1 ? 14 : -14), 74, (u - .4) / .58)
            break
          }
          case 'tug': {
            const pull = active * pulse(3)
            const strain = active * Math.abs(pulse(3))
            dog.x -= dir * 17 * active - 12 * pull
            dog.face = active > .3 ? (strain > .31 ? 7 : 5) : 0
            dog.lean = 4 * active - 6 * strain
            dog.turn = -.11 * strain
            dog.dip = 6 * active + 4 * dir * pull
            dog.paws[1] = .26 * strain
            dog.lift = 9 * hop((p - .84 - i * .03) / .13)
            if (strain > .86) fx('strain', dog.x - dir * 44, 51, strain, -dir * .5)
            break
          }
          case 'duck': {
            // Two dogs reach for one squeaky duck. The toy changes hands on
            // contact, with a short squash before each release.
            const k = 3 * clamp01((p - .08) / .6), u = k % 1
            const wrestle = windowed(.65, .73, .88, .98)
            const shake = 7 * pulse(12) * wrestle
            const phase = Math.floor(k) % 2
            const flight = smooth((u - .22) / .72)
            const from = phase ? -1 : 1
            const touch = phase === i ? 1 - flight : flight
            dog.x += dir * ((9 * touch - 5) * active * (1 - wrestle) + 9 * wrestle) + shake
            dog.face = wrestle > .5 ? 2 : touch > .78 ? 1 : 3
            dog.turn = (.22 * touch - .13) * active
            dog.dip = 7 * touch * active
            dog.lift = 13 * hop((u - .34) / .62) * (phase === i ? .6 : 1)
            dog.paws[1] = Math.max(wrestle, touch * active)
            dog.reach = 37
            if (blue) {
              scene.duck = { x: 150 + from * 16 * (2 * flight - 1) * (1 - wrestle) + shake, y: 95 - 70 * hop(flight) - 6 * wrestle,
                spin: from * tau * flight + .032 * shake, dir: from, size: active, squash: .22 * hop(u / .22) + .02 * Math.abs(shake) }
              burst('star', 150 - 16 * from, 76, u / .39, 4)
              if (wrestle > .5) fx('strain', 150 + shake, 54, wrestle, -.24)
            }
            break
          }
          case 'rumble': {
            const tumble = windowed(.07, .27, .67, .85)
            dog.x += dir * 37 * tumble + 25 * pulse(2) * tumble
            dog.lift = 19 * hop(((p * 5 + i * .46) % 1)) * active
            dog.face = tumble > .4 ? 2 : p > .66 ? 3 : 1
            dog.turn = tumble * wave * .4
            dog.paws = [tumble, tumble]
            if (blue) scene.cloud = { x: 150 + 25 * pulse(2), size: tumble }
            if (p > .7) for (let k = 0; k < 3; k++) {
              const a = tau * (p * 4 + k / 3)
              fx('star', dog.x + 33 * Math.cos(a), 20 + 6 * Math.sin(a), .85 * hop((p - .7) / .3), a)
            }
            break
          }
          case 'bubbles': {
            const k = p * 2, u = k % 1
            const hit = Math.floor(k) === i
            const jump = hit ? hop((u - .28) / .52) : 0
            dog.lift = 21 * jump
            dog.paws[1] = jump
            dog.reach = 36
            dog.x += dir * 5 * jump
            dog.turn = -.16 * active + .24 * jump
            dog.face = jump > .85 ? 1 : 3
            if (hit) {
              if (u < .54) fx('bubble', 150 - dir * 16 + 11 * Math.sin(u / .54 * tau), 119 - 105 * u, 1.36 * smooth(u * 7))
              burst('drop', 150 - dir * 16, 62, (u - .53) / .45, 7)
            }
            for (let j = 0; j < 3; j++) {
              const v = (p * 1.3 + j / 3 + i * .16) % 1
              fx('bubble', 150 - dir * (120 + 13 * Math.sin(v * 9 + j)), 130 - 111 * v, (.59 + j * .22) * hop(v) * active)
            }
            break
          }
          case 'milk': {
            const q = p - i * .045
            const drink = smooth((q - .13) / .13) - smooth((q - .69) / .11)
            const lap = .5 + .5 * Math.sin(48 * q)
            dog.dip = (15 + 5 * lap) * drink
            dog.turn = .09 * active * (1 - drink)
            dog.face = drink > .55 ? 4 : q > .7 ? 1 : 0
            dog.milk = { level: 1 - clamp01((q - .23) * 1.94), drink, lap, moustache: smooth((q - .64) / .1) * active }
            if (drink > .9 && lap > .35) for (const s of [-1, 1]) {
              fx('milk', dog.x + s * (22 + 12 * lap), 120 - 7 * lap, .75 * lap, .45 * s)
            }
            if (q > .72) fx('heart', dog.x + dir * 41, 53 - 33 * (q - .72) / .28, hop((q - .72) / .25))
            break
          }
          case 'cuddle': {
            const tuck = windowed(.04, .38, .84, .99)
            const yawn = hop((p - .05 - i * .11) / .26)
            const sleepy = p > .25 + i * .1 && p < .93
            dog.x += dir * 15 * tuck
            dog.dip = (blue ? 21 : 14) * tuck - 9 * yawn
            dog.turn = .21 * tuck - .19 * yawn
            dog.lean = 3 * tuck
            dog.face = yawn > .42 ? 8 : sleepy ? 4 : 0
            dog.paws[0] = .67 * yawn
            scene.quilt = tuck
            if (sleepy) {
              const u = ((p - .25) * 3.5 + i * .6) % 1
              fx('sleep', dog.x - dir * (28 + 18 * u), 54 - 35 * u, hop(u) * (1 + u * .25), dir * -.19)
            }
            break
          }
          case 'poop': {
            const react = windowed(.1, .31, .81, .99)
            if (blue) {
              dog.x -= 28 * react
              dog.lift = 17 * hop((p - .14) / .21)
              dog.face = react > .9 ? 2 : react > .08 ? 3 : 0
              dog.turn = -.14 * react
              dog.paws = [.8 * react, .8 * react]
              dog.cover = true
              fx('alarm', dog.x + 44, 32, react, .23)
              fx('drop', dog.x - 43, 64 + 10 * wave, react * 1.34, -.4)
            } else {
              const lunge = windowed(.12, .32, .76, .9)
              const eat = clamp01((p - .32) / .42) * 3
              const bite = hop(eat % 1)
              dog.bite = bite
              dog.x -= 17 * lunge
              dog.lean = 5 * lunge
              dog.face = bite > .32 ? 8 : p > .74 ? 1 : lunge > .2 ? 4 : 0
              dog.dip = (1 + 11 * bite + 14 * eat / 3) * lunge
              dog.turn = .13 * (1 - lunge)
              scene.treat = { x: 185, y: 134, size: active * (1 - (Math.floor(eat) + smooth((eat % 1 - .35) / .24)) / 3), eater: id }
              if (eat > 0 && eat < 3) burst('crumb', 185, 117, (eat % 1 - .57) / .43, 6)
              if (p > .73) fx('heart', dog.x + 40, 61 - (p - .73) * 147, hop((p - .73) / .27))
            }
            break
          }
        }
        const side = dog.face >= 5 && dog.face <= 7
        dog.hx = dog.x + dir * dog.lean
        dog.hy = 79 - dog.lift + dog.dip + wave * (name === 'kiss' ? 0 : 1.6)
        const c = Math.cos(dog.turn), s = Math.sin(dog.turn)
        const mx = side ? 84 : 0, my = side ? 39 : 43
        dog.jaw = { x: dog.hx + dir * headSize * (mx * c - my * s), y: dog.hy + headSize * (mx * s + my * c) }
      }
      if (spec.guest) playWithGuest(scene, time, fx, burst)
      return scene
    }

    function wink(scene, ms) {
      if (!scene.guest || ms < 0 || ms >= 850) return scene
      const t = ms / 850
      return {
        ...scene, guest: { ...scene.guest, wink: t < .48 },
        effects: scene.effects.concat({ kind: 'heart', x: scene.guest.x + 45 + 10 * t,
          y: 52 - 40 * t, size: hop(t), angle: t * .4 }),
      }
    }

    function drawInteraction(g, atlas, scene, portraits) {
      const ink = '#4b2822', cream = '#fff0cc', pink = '#ff7185'
      const { actors, p, active } = scene
      const at = (x, y, angle, sx, sy, fn) => {
        g.save()
        g.translate(x, y)
        g.rotate(angle)
        g.scale(sx, sy)
        fn()
        g.restore()
      }
      function fill(shape, color, line, width = 1.8) {
        if (color) { g.fillStyle = color; g.fill(shape) }
        if (line) { g.strokeStyle = line; g.lineWidth = width; g.stroke(shape) }
      }
      const path = (d, ...paint) => fill(new Path2D(d), ...paint)
      const oval = (x, y, rx, ry, ...paint) => {
        const shape = new Path2D()
        shape.ellipse(x, y, rx, ry, 0, 0, tau)
        fill(shape, ...paint)
      }
      const grad = (y, bottom, ...colors) => {
        const gradient = g.createLinearGradient(0, y, 0, bottom)
        colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c))
        return gradient
      }
      function paw(row, x, y, angle, size, pads) {
        at(x, y, angle, size, size, () =>
          g.drawImage(atlas, 2304 + (pads ? 128 : 7), row + 33, 112, 100, -56, -50, 112, 100))
      }
      // A seated pose keeps the hips, knees and feet fixed on the ground.
      // Shoulder and neck follow a small forward lean. The active elbow bends
      // downwards along a two-link chain, leaving the wrist free to turn.
      function drawGuest(girl) {
        const { x, front, lean, bob, tilt, hand } = girl
        const outline = '#5a323a'
        const pen = (shape, color, width) => path(shape, null, color, width)
        const dot = (x, y, r, color) => oval(x, y, r, r, color)
        const fabric = grad(74, 117, '#ffdee3', '#ffb6c9', '#f48ba9', '#dc6e92')
        const skin = grad(74, 121, '#ffebd9', '#ffd4bd', '#f9ac99')
        function skirt(d) {
          const shape = new Path2D(d)
          fill(shape, grad(101, 134, '#c7728f', '#ffd5d7', '#ffe9dc'))
          g.save()
          g.clip(shape)
          for (let i = -5; i <= 5; i++) {
            const line = 'M' + (i * 7) + ' 101 l' + (i * 2 + (front ? 0 : 6)) + ' 36'
            pen(line, '#bb769483', 4.5)
            pen(line, '#fff5ee', .84)
          }
          for (let j = 0; j < 3; j++) {
            const band = 'M-30 ' + (105 + j * 9) + ' q28 10 69 2'
            pen(band, '#c0799075', 3.6)
            pen(band, '#fffcef', .96)
          }
          g.restore()
          fill(shape, null, outline, 1.25)
        }
        function seated() {
          oval(0, 135, front ? 36 : 45, 4.5, '#70432626')
          if (front) {
            for (const s of [-1, 1]) at(19 * s, 127, .13 * s, s, 1, () => {
              oval(0, 0, 13.8, 9.6, grad(-10, 9, '#ec9e88', '#ffd7bd', '#fff1da'), outline, 1.3)
              path('M-8 2 Q0 7 9 1', null, '#f6bcaa', 1.25)
            })
            skirt('M-20 105 Q-32 109 -34 123 Q-28 129 -19 126 Q-12 132 0 128 Q13 132 20 126 Q29 129 34 123 Q33 112 20 105Z')
          } else {
            path('M-27 120 Q8 120 21 116 C38 111 40 134 23 135 L-25 135Z', skin, outline, 1.25)
            path('M-39 126 Q-32 125 -31 119 L-16 122 L-15 135 L-39 135Z', '#fff6e7', outline, 1.4)
            path('M-24 134 Q-30 139 -39 136 Q-46 134 -41 126 L-36 117 Q-30 111 -27 119 L-24 123 Q-29 127 -23 129Z',
              grad(116, 136, '#ffe6df', '#ffafbc', '#eb668d'), outline, 1.36)
            path('M-38 136 Q-46 134 -41 126 L-36 117 Q-34 115 -32 116 L-38 129 Q-39 133 -36 136Z','#fff0df',outline,.9)
            pen('M-34 120 l5 3 M-35 123 l5 3 M-36 126 l5 3', '#fffef2', 1.54)
            skirt('M-19 104 Q-32 121 -23 130 Q-6 135 8 132 L13 130 Q19 132 31 125 Q35 118 28 112 L18 106Z')
          }
        }
        function torso() {
          const h = lean
          const shape = 'M-23 109 Q-22 93 ' + (h - 19) + ' ' + (80 + bob) +
            ' q5 -8 23 -8 q18 0 19 12 L23 108 Q26 113 22 115 Q0 120 -23 114Z'
          path(shape, fabric, outline, 1.48)
          pen('M-17 111 Q-5 116 19 112', '#ffdae1', 1.36)
          pen('M-17 108 q5 -2 13 -1 M20 99 l-6 4', '#df8099', 1.1)
          at(h + (front ? 0 : 6), 74 + bob, front ? 0 : -.1, 1, 1, () => {
            path('M-8 -9 L-10 4 Q-1 16 9 5 L7 -7Z', '#ffd6be', '#b86a66', 1.05)
            pen('M-10 4 Q-2 14 10 4', '#422b38', 1.16)
            dot(1, 9, 2.36, '#b2662c')
            dot(1, 8.9, 1.89, '#ffdd6d')
            dot(.47, 8.35, .66, '#fff7da')
          })
          if (!front) {
            pen('M' + (h + 14) + ' 78 L-12 114', '#ae4568', 3.1)
            pen('M' + (h + 14) + ' 78 L-12 114', '#ff6898', 1.88)
            path('M-24 108 Q-16 104 -3 110 L-3 121 Q-5 126 -22 122Z', '#f576a4', outline, 1.15)
            pen('M-22 111 Q-13 118 -4 112', '#ffd7dd', 1.28)
            dot(-14, 114, 1.5, '#ffd778')
            dot(-24, 118, 5.6, '#739ce8')
            for (const s of [-1, 1]) {
              dot(-24 + s * 3.5, 113.7, 1.85, '#394579')
              dot(-24 + s * 2, 117, 1.18, 'white')
              dot(-24 + s * 2, 117, .68, '#292349')
            }
          }
        }
        function sleeve(ax, ay, wx, wy, side) {
          const dx = wx - ax, dy = wy - ay
          const span = Math.max(1, Math.hypot(dx, dy))
          const bend = front ? 7.4 : Math.min(16.5, Math.sqrt(Math.max(4, 24.4 ** 2 - .25 * span ** 2)))
          const ex = (ax + wx) / 2 - side * dy * bend / span
          const ey = (ay + wy) / 2 + side * dx * bend / span
          const mix = (elbow, end) => elbow * .78 + end * .22
          const seam = 'M' + ax + ' ' + ay + ' L' + mix(ex, ax) + ' ' + mix(ey, ay) + ' Q' +
            ex + ' ' + ey + ' ' + mix(ex, wx) + ' ' + mix(ey, wy) + ' L' + wx + ' ' + wy
          pen(seam, outline, 12.3)
          pen(seam, skin, 9.66)
          const length = Math.min(18, Math.hypot(ex - ax, ey - ay) - 2.5)
          at(ax, ay, Math.atan2(ey - ay, ex - ax) - Math.PI / 2, 1, 1, () => {
            const l = length
            path('M-7 0 Q-5 -9 3 -7 Q10 -6 8 5 L10 ' + l + ' q-9 4 -20 0Z',
              grad(-5, l, '#ffe3e6', '#ffbed1', '#ffadc3', '#f292aa'), outline, 1.28)
            pen('M-8 ' + (l - 2.3) + ' q8 3 16 0', '#ffdde4', 1.42)
            pen('M4 4 q0 5 3 9', '#eb92ae', 1.23)
          })
        }
        function fingers(x, y, angle, kind, flip = 1) {
          at(x, y, angle, 1, flip, () => {
            const palm = grad(-6, 6, '#ffeddd', '#ffddc8', '#ffbcaa')
            if (kind === 'palm') {
              path('M-5 -3 Q-4 -6 -1 -6 L3 -8 Q6 -8 4 -5 L3 -4 L8 -4 Q11 -4 10 -2 Q13 -1 11 1 Q12 3 9 4 Q8 6 5 6 L-2 5 Q-6 4 -5 -3Z', palm, outline, 1.1)
              pen('M6 -1.8 h4 M6 .9 h4 M5 3.4 h3 M-2 -4 Q1 -2 0 1', '#dc8276', .77)
            } else if (kind === 'point') {
              path('M-5 -4 L10 -5 Q14 -3 10 -2 L6 -1 Q8 5 2 5 L-5 4Z', palm, outline, 1.06)
              pen('M2 -1 L6 -1 M2 2 L5 2', '#d98576', .7)
            } else if (kind === 'cup') {
              path('M-6 -2 Q-4 -7 1 -6 L0 -3 Q4 -2 9 -5 Q12 -5 10 -1 Q6 6 -5 4Z', palm, outline, 1.08)
              pen('M3 1 L9 -2', '#d78676', .8)
            } else if (kind === 'grip') {
              oval(0, 0, 6.5, 5.55, palm, outline, 1.12)
              pen('M-1 -4 Q2 -2 1 0 M2 0 L6 0 M2 2 L5 2', '#da7f76', .87)
            } else {
              path('M-5 -4 Q2 -5 7 -1 Q11 1 9 3 Q8 5 4 5 Q-3 5 -6 3Z', palm, outline, 1.1)
              pen('M4 1 L8 3 M2 2 L5 4', '#db897e', .74)
            }
            if (kind !== 'grip') oval(-4.3, 0, 2.35, 3.37, '#ffdcc3')
          })
        }
        function portrait(closed) {
          const cell = portraits.width / 2
          const size = front ? 77 : 85
          const offset = front ? -39.7 : -49
          const top = front ? -61 : -66
          at(x + lean + (front ? 0 : 1), 77 + bob, tilt, 1, 1, () => {
            const frame = closed ? 1 : 0
            g.drawImage(portraits, frame * cell, front ? cell : 0, cell, cell, offset, top, size, size)
            if (girl.wink && !closed) {
              // Swap only the eye under one lens using the paired blink cel.
              g.save()
              g.beginPath()
              const u = front ? .633 : .772, v = front ? .522 : .531
              g.ellipse(offset + u * size, top + v * size, size * (front ? .107 : .062), size * .063, -.09, 0, tau)
              g.clip()
              g.drawImage(portraits, cell, front ? cell : 0, cell, cell, offset, top, size, size)
              g.restore()
            }
          })
        }
        at(x, 0, 0, 1, 1, () => {
          seated()
          path('M-19 41 C-37 64 -25 95 -42 108 Q-31 107 -26 98 Q-27 107 -20 111 Q-17 102 0 105 Q22 110 28 95 Q35 81 21 47 Q0 24 -19 41Z',
            grad(55, 116, '#2c1b1b', '#482c2f', '#68403c'), '#382121', 1.28)
          pen('M-27 73 Q-26 93 -36 104 M-20 88 q-8 12 -2 21', '#a26856', 1.1)
          if (!front) {
            sleeve(17 + lean, 87 + bob, 28, 112, 1)
            fingers(30, 115, .56, 'lap')
          }
          torso()
        })
        portrait(girl.smile || girl.blink)
        if (front) {
          for (const s of [-1, 1]) at(x, 0, 0, s, 1, () => {
            const reach = 2.7 * (girl.fold || 0)
            sleeve(16, 89 + bob * .43, 16, 118 - reach, -1)
            fingers(12, 120 - reach, Math.PI - .28, 'lap', -1)
          })
        } else {
          const wristX = hand.x - 4.2 * Math.cos(hand.angle)
          const wristY = hand.y - 4.2 * Math.sin(hand.angle)
          sleeve(x + lean + 2, 86 + bob, wristX, wristY, 1)
          if (girl.light) at(hand.x, hand.y, girl.light.angle, girl.light.size, girl.light.size, () => {
            glow(g, 0, -22, 25, '#ff91c8')
            path('M-3 9 L-3 -16 L3 -16 L3 9Z', '#ff68b0', '#ae366b', 1.32)
            pen('M-3 6 H3 M-3 -9 H3', '#ffeced', 1.66)
            path('M0 -11 C-28 -29 -8 -40 0 -30 C10 -40 26 -28 0 -11Z',
              grad(-33, -11, '#ffd2fd', '#ff4ea3', '#ffc7f0'), '#bd3779', 1.5)
            pen('M1 -29 L-3 -22 L2 -23 L-1 -16', '#fff6af', 1.7)
            pen('M-10 -26 Q-10 -31 -6 -31', 'white', 2)
          })
          fingers(hand.x, hand.y, hand.angle, hand.kind)
        }
      }
      function playBall(ball) {
        at(ball.x, ball.y, ball.spin, 1, 1, () => {
          oval(0, 0, 10, 10, grad(-10, 10, '#ffd284', '#ff7945', '#e83954'), '#822939', 1.4)
          path('M-9 1 Q-1 -8 9 1 M-5 -7 Q2 0 -5 8', null, '#fff8d6', 2.27)
          oval(4, 3, 1.8, 1.8, 'white')
        })
      }

      function flutter({x, y, wings, size}) {
        at(x, y, -.16, size, size, () => {
          for (const s of [-1, 1]) at(0, 0, 0, s * wings, 1, () => {
            path('M0 0 C-1 -11 17 -17 12 -5 Q11 -2 7 -1 C16 4 7 12 0 2Z', grad(-11, 9, '#86faff', '#68bbfe', '#b3a2ff'), '#51346f', 1.42)
            oval(8, -7, 2.8, 1.9, '#fff8d6')
            oval(6, 3.6, 1.6, 1.48, '#ffe3f6')
            path('M0 -3 Q1 -8 5 -8', null, '#402845', .87)
          })
          oval(0, 0, 1.6, 4.7, '#482942')
        })
      }


      function drawDog(dog) {
        const blue = dog.id === 'blue', row = blue ? 0 : 256
        const { x, dir, lift, dip, face } = dog
        const trim = blue ? '#99c7f8' : '#fff2ae'
        const mid = blue ? '#385584' : '#ffcd39'
        const seam = blue ? '#192c55' : '#c4771d'
        const crouch = Math.min(1, dip / 18)
        oval(x, 135, (32 - lift * .43) * dog.scale, 4.4, '#6d322023')
        g.save()
        g.translate(x, 135 - lift)
        g.scale(dog.scale, dog.scale)
        g.translate(-x, lift - 135)
        at(x, 112 - lift + crouch * 4, 0, dir, 1, () => {
          at(-21, 4, .22 + .36 * dog.wag, -.185, .185, () =>
            g.drawImage(atlas, 2338, row + 132, 181, 113, -14, -86, 181, 113))
          for (const s of [-1, 1]) paw(row, s * 21, 17 - crouch * 4, s * .12, .157, false)
          at(0, 0, 0, 1 + crouch * .05, 1 - crouch * .22, () => {
            const cloth = grad(-18, 19, trim, mid, mid, seam)
            path('M-29 9 Q-32 -9 -18 -21 L17 -21 Q33 -12 29 10 Q27 20 0 19 Q-25 20 -29 9Z', cloth, ink, 2)
            path('M-26 10 Q-14 18 25 12', null, seam, 1.5)
            path('M-17 -11 Q-8 0 -1 3 Q5 1 18 -11 L12 -17 L-14 -17Z', cream, ink, 1.6)
            path('M0 3 L0 16', null, seam, 1.6)
            oval(0, 8, 2.8, 2.8, '#ffe486', ink, 1.2)
            oval(-.6, 7, .9, .9, 'white')
          })
          if (dog.milk) for (const s of [-1, 1]) {
            oval(20 * s, 4, 9, 12, grad(-8, 16, trim, mid, seam), ink)
            paw(row, 20 * s, 13, .2 * s, .16, false)
          }
        })
        at(dog.hx, dog.hy, dir * dog.turn, dir * headSize, headSize, () => {
          g.drawImage(atlas, face * 256, row, 256, 256, -128, -128, 256, 256)
        })
        // Sleeves run up to the wrist. Only the rounded toes clear the cuff.
        for (const [j, raise] of dog.paws.entries()) {
          const s = dir * (j ? 1 : -1)
          const reach = dog.cover ? 8 : dog.reach || 34
          const stride = (dog.step || 0) * (j ? 1 : -1)
          const px = x + s * (13 + (reach - 13) * raise) + stride * 2.6
          const py = 129 - lift - raise * (dog.cover ? 38 : 40) - 4 * Math.max(0, stride)
          const shoulder = x + s * (16 + 5 * raise), top = 114 - lift - 4 * raise + crouch * 6
          if (dog.milk) continue
          const a = Math.atan2(shoulder - px, py - top)
          const length = Math.hypot(px - shoulder, py - top)
          at(shoulder, top, a, 1, 1, () => {
            const h = Math.max(2, length - 4)
            const edge = 'M-8 1 Q-9 -9 0 -9 Q9 -9 8 1 L8 ' + h + ' Q0 ' + (h + 5) + ' -8 ' + h + 'Z'
            path(edge, grad(-9, h, trim, mid, mid, seam), ink, 1.7)
            path('M-7 ' + (h - 2) + ' q7 4 14 0', null, trim, 3.2)
          })
          if (j && dog.wand) {
            const { size, angle } = dog.wand
            at(px, py, angle * dir, size * dir, size, () => {
              path('M0 4 L12 -33', null, ink, 6)
              path('M0 4 L12 -33', null, '#c58cff', 3)
              glow(g, 12, -33, 16, '#ffe585')
              effect({ kind: 'star', x: 12, y: -33, size: 1, angle })
            })
          }
          paw(row, px, py, s * raise * .38, .155 + raise * .037, raise > .5 && !dog.cover)
        }
        if (dog.christmas) santa(dog)
        if (dog.party) hat(dog)
        g.restore()
        if (dog.milk) {
          const { level, drink, lap, moustache } = dog.milk
          const { x: mx, y: my } = dog.jaw
          if (drink > .35) oval(mx, my + 1, 4.8, 3 + 6 * lap, pink, '#88352b', 1.35)
          at(x, 137, 0, active, active, () => {
            path('M-26 -16 L-21 -3 Q-18 1 0 1 Q18 1 21 -3 L26 -16Z', grad(-16, 0, trim, mid, seam), ink)
            oval(0, -16, 26, 5.8, trim, ink, 1.65)
            oval(0, -16 + (1 - level) * 1.6, 21 + level * 2, 2.1 + 2 * level, '#fffffd', '#97c8da', 1.1)
            for (const s of [-1, 1]) oval(s * 13, -6, 1.5, 1.5, cream)
            oval(0, -5, 3, 1.9, cream)
            for (const s of [-1, 0, 1]) oval(s * 3, -9 + Math.abs(s), 1.2, 1.2, cream)
          })
          if (moustache > 0) at(mx, my - 2, 0, moustache, moustache, () => {
            path('M0 -2 C-8 -6 -7 1 -14 0 Q-8 8 0 3 Q8 8 14 0 C7 1 8 -6 0 -2Z', 'white', '#96c2d7', 1.1)
            oval(9, 7, 1.7, 2.1, 'white')
          })
        }
      }
      function rope(a, b) {
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        const sag = Math.max(1, 10 - (length - 65) * .46)
        at(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), 1, 1, () => {
          const shape = 'M0 0 Q' + length / 2 + ' ' + sag * 2 + ' ' + length + ' 0'
          path(shape, null, ink, 8.6 * active)
          path(shape, null, '#ef6258', 5.6 * active)
          g.setLineDash([3, 5])
          path(shape, null, cream, 4.9 * active)
          g.setLineDash([])
          for (const x of [7, length - 7]) {
            oval(x, 1, 5, 6.6, '#51cbc6', ink, 1.55)
            oval(x - 1, -1, 2, 2.7, '#a9fff0')
          }
          at(length / 2, sag, p * tau, 1, 1, () => {
            oval(0, 0, 9, 9, '#ffbd42', ink)
            path('M-7 -5 Q-1 -5 5 7 M-4 -8 Q3 -7 8 3', null, cream, 2.5)
          })
        })
      }
      function duck({ x, y, size, squash, spin, dir }) {
        at(x, y, spin, dir * size * (1 + squash), size * (1 - squash), () => {
          path('M-18 -1 Q-14 4 -7 0 C-16 -17 10 -23 11 -8 L12 0 Q18 16 -4 14 Q-19 13 -18 -1Z',
            grad(-16, 15, '#fff690', '#ffda23', '#ff9825'), ink, 2)
          path('M9 -6 Q21 -10 17 -3 Q15 1 9 -1Z', '#ff8141', ink, 1.55)
          path('M-13 3 Q-7 1 0 4 Q-5 13 -13 3Z', '#ffc346', '#d16c22', 1.2)
          oval(5, -9, 2.3, 2.9, ink)
          oval(4.6, -10, .8, .8, 'white')
          oval(1, -4, 3.3, 1.65, '#ff966e')
          path('M-5 -12 Q-3 -15 0 -14', null, 'white', 2.4)
        })
      }
      function swirl({ x, y, size }) {
        at(x, y, 0, size, size, () => {
          path('M-16 -1 Q-25 -4 -16 -12 Q-19 -18 -10 -21 Q-11 -25 -5 -28 Q0 -30 -3 -35 Q9 -34 11 -23 Q19 -21 16 -13 Q26 -7 17 -1 Q0 2 -16 -1Z',
            grad(-34, 0, '#db8c4b', '#a25a31', '#74391e'), ink, 2)
          path('M-16 -12 Q-12 -14 -6 -14 M16 -13 Q12 -15 9 -15 M-10 -21 Q2 -22 11 -23', null, '#703619', 1.7)
          path('M-11 -17 l3 -1 M-15 -8 l2 -1 M-4 -26 l3 -1', null, '#ffcd87', 2)
          for (const s of [-1, 1]) {
            oval(s * 6, -13, 3.4, 4.3, '#fff9f3')
            oval(s * 5.8, -13, 1.65, 2.65, ink)
            oval(s * 10, -9, 2.5, 1.6, '#f18972')
          }
          path('M-4 -8 Q0 -6 4 -8 Q1 0 -4 -8Z', 'white')
        })
      }
      function cloud({ x, size }) {
        at(x, 91, 0, size, size, () => {
          const a = tau * p * 5
          const puff = new Path2D()
          for (let j = 0; j < 12; j++) {
            const v = tau * j / 12 + a / 3
            const r = 22 + 4 * Math.sin(a + j)
            const cx = Math.cos(v) * 55, cy = Math.sin(v) * 27
            puff.moveTo(cx + r, cy)
            puff.arc(cx, cy, r, 0, tau)
          }
          puff.moveTo(59, 0)
          puff.ellipse(0, 0, 59, 31, 0, 0, tau)
          fill(puff, null, '#95542e', 3.4)
          fill(puff, grad(-48, 47, '#fffcf0', '#ffe6be', '#ebb885'))
          for (const s of [-1, 1]) {
            const phase = a + s * 1.4
            const y = -14 + 17 * Math.sin(phase)
            paw(s < 0 ? 0 : 256, s * (48 + 13 * Math.cos(phase)), y, s * .65, .224, true)
            at(s * 23, s * 5, phase, .86, .86, () => {
              path('M-14 6 Q-3 23 14 7 Q27 -14 2 -19 Q-17 -19 -13 -4 Q-8 5 1 -2', null, '#d8965b', 2.5)
              path('M-8 -24 Q-1 -29 14 -21', null, '#fffdf1', 3)
            })
            effect({ kind: 'star', x: s * 83, y: y - 13, size: 1.1, angle: phase })
            oval(s * (89 + 6 * Math.sin(phase)), 25, 8, 6, cream, '#aa6440', 1.5)
          }
        })
      }
      function meteor({ x, y }) {
        const trail = ['#fc617e', '#ffab3a', '#ffe764', '#61d5bb', '#739cff', '#b377eb']
        for (let j = 0; j < trail.length; j++) {
          const band = j - 2.5
          const ribbon = new Path2D()
          for (let n = 0; n <= 28; n++) {
            const q = n / 28
            const a = starFlight(p - .15 * q)
            const shift = 2.8 * band * (1 - .85 * q)
            ribbon.lineTo(a.x + shift * .72, a.y + shift)
          }
          g.save()
          g.globalAlpha = active * (1 - smooth((p - .77) / .14))
          fill(ribbon, null, trail[j], 3.1)
          g.restore()
        }
        for (let k = 0; k < 7; k++) {
          const u = (p * 6 + k / 7) % 1
          const a = starFlight(p - .19 * u)
          const size = hop(u) * .48 * active * (1 - smooth((p - .76) / .15))
          if (size > .02) effect({kind: 'star', x: a.x + 14 * Math.sin(9 * k), y: a.y + 14 * u, size, angle: k + u})
        }
        const angle = .54 * Math.sin(16 * p) * (1 - smooth((p - .62) / .15))
        glow(g, x, y, 29 * active + .1, '#ffcb54')
        at(x, y, angle, active, active, () => {
          effect({ kind: 'star', x: 0, y: 0, size: 1.59, angle: 0 })
          for (const s of [-1, 1]) {
            oval(s * 4, 0, 1.25, 2.1, ink)
            oval(s * 6, 3, 2, 1.1, '#ff9985')
          }
          path('M-2 3 Q0 6 2 3', null, ink, 1.3)
        })
      }
      function blossom() {
        // Land on the nose, scatter petals on the sneeze, flutter away.
        const yellow = actors[1]
        const noseX = yellow.hx + 8 * Math.sin(yellow.turn)
        const noseY = yellow.hy + 5 * Math.cos(yellow.turn)
        const arrive = smooth((p - .025) / .35), go = smooth((p - .54) / .38)
        const x = 28 + (noseX - 28) * arrive - 143 * go
        const y = 50 + (noseY - 50) * arrive - 32 * hop(arrive) - (noseY - 42) * go - 32 * hop(go)
        const flap = .66 + .34 * Math.sin(p * tau * 9)
        at(x, y, .12 * Math.sin(30 * p), active, active, () => {
          for (const s of [-1, 1]) {
            at(0, 0, 0, s * flap, 1, () => {
              path('M1 -2 Q5 -19 16 -14 Q21 -5 11 0 Q15 8 9 9 Q3 9 1 2Z',
                grad(-15, 8, '#a0f8ff', '#5ba0ed', '#a989fd'), '#4a377d', 1.8)
              path('M1 0 Q7 -1 12 -6 M3 1 L8 4', null, '#54449b', 1.4)
              oval(12, -10, 2.7, 2.1, '#fffdea')
              oval(9, 5, 1.4, 1.4, '#ffe585')
            })
          }
          oval(0, 0, 2, 6, '#453267')
          path('M0 -4 Q-1 -11 -5 -10 M0 -4 Q1 -11 5 -10', null, '#453267', 1.6)
        })
        const petal = (x, y, a, size) => at(x, y, a, size, size, () =>
          path('M0 6 Q-10 -2 -3 -6 L0 -4 L3 -6 Q10 -2 0 6Z',
            grad(-5, 6, '#ffe6ef', '#ff99b7'), '#d95987', 1.1))
        for (let j = 0; j < 23; j++) {
          const u = (j * .618 + p * 1.38) % 1, a = j * 17 + p * 7
          petal(22 + (j * 131 % 253) + 13 * Math.sin(a), 8 + u * 129,
            a, active * hop(u) * (.5 + .4 * Math.cos(j) ** 2))
        }
        const v = clamp01((p - .56) / .38)
        if (v > 0 && v < 1) for (let j = 0; j < 16; j++) {
          petal(185 - (51 + j * 6) * v, 93 - (32 + 44 * Math.sin(j * 2.9)) * hop(v) + v * 18,
            j + 11 * v, hop(v) * (j % 3 ? .74 : 1.16))
        }
      }
      function snow(flakesOnly) {
        for (let i = 0; i < 34; i++) {
          const u = (p * (1 + .33 * (i % 3)) + i * .618) % 1
          const x = 21 + 9 * Math.sin(u * 8 + i * 3) + i * 71 % 256
          const y = 7 + u * 129
          const size = active * hop(u)
          at(x, y, u * 3 + i, size, size, () => {
            if (i % 3) oval(0, 0, 1.9, 1.9, '#ffffff', '#7db7de', .86)
            else for (let j = 0; j < 3; j++) {
              g.rotate(Math.PI / 3)
              path('M-5 0 H5', null, '#72b5df', 2.7)
              path('M-5 0 H5', null, 'white', 1.15)
            }
          })
        }
        if (flakesOnly) return
        const { roll, pop, scarf } = scene.snowman
        at(150, 136, 0, active, active, () => {
          oval(0, 0, 46, 6, '#d0eafa', '#82b3d6', 1.2)
          const ice = grad(-36, 0, 'white', '#e4f7ff', '#95c4ec')
          const r = 6 + roll * 11
          for (const s of [-1, 1]) {
            const dx = 32 * (1 - roll) * s
            oval(dx, -r, r, r, ice, '#486a95', 1.5)
            oval(dx + 5 * Math.cos(roll * 9), -r - 5 * Math.sin(roll * 9), 2, 2, 'white')
          }
          at(0, -19 - 24 * pop, 0, pop, pop, () => {
            oval(0, 0, 14, 14, grad(-8, 14, '#fff', '#ccefff'), '#486a95', 1.6)
            for (const s of [-1, 1]) {
              oval(s * 6, -1, 1.5, 1.9, '#25334b')
              oval(s * 9, 3, 2.5, 1.6, '#ffabb2')
            }
            path('M1 -1 L-6 3 L1 4 Q5 2 1 -1Z', '#ff9a3c', '#b94c17', 1.2)
            path('M-3 7 Q0 10 3 7', null, '#3f5274', 1.3)
            at(0, 0, 0, scarf, scarf, () => {
              path('M-14 -7 Q-15 -23 0 -22 Q14 -23 14 -7Z', pink, ink, 1.6)
              oval(1, -24, 4, 4, cream, ink, 1.5)
              path('M-15 -12 Q0 -9 15 -12 L15 -6 Q0 -3 -15 -6Z', cream, ink, 1.4)
              path('M6 14 L13 11 Q16 18 22 18 L19 25 Q9 24 6 14Z', pink, ink, 1.6)
              path('M-13 10 Q0 14 13 10 L13 16 Q0 20 -13 16Z', pink, ink, 1.55)
              oval(0, 24, 2, 2, '#374668')
              oval(0, 32, 2, 2, '#374668')
            })
          })
        })
      }
      function balloons() {
        for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
          const x = 150 + s * (125 - 25 * j) + 4 * Math.sin(p * 10 + j + s)
          const y = 129 - active * (68 + j * 30 + 5 * Math.sin(p * 10 + j * 4 + s))
          const [edge, bright, light] = colors[(j + (s > 0 ? 0 : 2))]
          at(x, y, .12 * s, active, active, () => {
            path('M0 15 Q6 23 0 34 T0 55', null, '#9a6352', 1.1)
            path('M0 12 L-3 19 L3 19Z', bright, edge, 1.4)
            oval(0, 0, 13, 16, grad(-15, 13, light, bright, edge), edge, 1.8)
            oval(-6, -8, 2, 3.8, '#fffcee')
          })
        }
      }
      function confetti() {
        for (let i = 0; i < 48; i++) {
          const u = (p * 1.92 + i * .387) % 1, a = tau * u
          const x = 18 + (i * 171 % 264) + 9 * Math.sin(a + i)
          const y = 8 + u * 127
          const size = hop(u) * active
          const [edge, tint] = colors[i % 4]
          at(x, y, a * 2 + i, size * Math.cos(i + a), size, () => {
            if (i % 5) path('M-2 -4 H2 V4 H-2Z', tint, edge, .88)
            else path('M-3 -7 C6 -7 -6 -1 2 0 C8 1 -5 3 2 7', null, edge, 2.2)
          })
        }
      }
      function hat(dog) {
        const [edge, tint] = colors[dog.id === 'blue' ? 2 : 1]
        at(dog.hx, dog.hy, dog.dir * dog.turn, dog.party, dog.party, () => {
          path('M-14 -24 L0 -49 L14 -24 Q0 -18 -14 -24Z', tint, ink, 1.7)
          path('M-9 -31 L5 -39 L8 -34 L-5 -23 L-13 -25Z', cream)
          path('M-14 -24 Q0 -18 14 -24', null, edge, 2.5)
          oval(0, -49, 4.3, 4.3, '#fff6b7', ink, 1.6)
        })
      }
      function magic({ x, strength, phase }) {
        for (let j = 0; j < 12; j++) {
          const a = phase * tau * 2 + j * Math.PI / 6
          const px = x + Math.sin(a) * 43, py = 74 + j * 4 + Math.cos(a) * 9
          if (Math.cos(a) > 0 || Math.abs(px - x) > 25) {
            effect({ kind: j % 4 ? 'star' : 'heart', x: px, y: py, size: strength * (.32 + .26 * Math.cos(a)), angle: a })
          }
        }
      }
      function santa(dog) {
        const { id, hx, hy, dir, turn, christmas } = dog
        const red = grad(-50, -18, '#ff8874', '#ed3e3b', '#b61f36')
        const fur = '#fff9df'
        at(hx, hy, dir * turn, dir * christmas, christmas, () => {
          // Keep both ear tips and the bone clip visible under the fur trim.
          path('M-24 -21 Q-27 -44 -43 -36 Q-31 -59 -10 -49 Q13 -47 20 -28Z', red, ink, 2)
          path('M-24 -40 Q-14 -47 -2 -38', null, '#ff9585', 2.6)
          path('M-27 -25 Q-30 -30 -25 -32 Q-24 -36 -18 -35 Q-13 -39 -8 -36 Q-3 -40 3 -36 Q9 -38 14 -33 Q22 -34 22 -29 Q29 -26 24 -20 Q20 -17 14 -21 Q9 -19 4 -23 Q-1 -21 -6 -23 Q-10 -20 -16 -22 Q-24 -17 -27 -25Z',
            fur, ink, 1.7)
          oval(-42, -35 + 2 * dog.wag, 7.1, 6.7, fur, ink, 1.7)
          oval(-9, -30, 3.1, 2.9, '#ef3d3b', '#a9312e', 1.1)
          path('M-11 -30 Q-19 -26 -18 -32 Q-15 -35 -11 -30 M-7 -30 Q-2 -36 0 -31 Q-2 -27 -7 -30Z', '#31a476', '#14523c', 1)
        })
        at(dog.x, 110 - dog.lift, 0, dir * christmas, christmas, () => {
          const scarf = id === 'yellow' ? '#da3642' : '#169777'
          path('M-17 -3 Q0 2 18 -3 Q22 1 18 5 Q0 10 -17 5Z', scarf, ink, 1.3)
          path('M-15 -1 L-12 5 M13 -1 L10 5', null, cream, 2.3)
          oval(0, 6, 4.8, 4.8, '#ffd94d', ink, 1.3)
          path('M0 7 v3', null, ink, 1.1)
        })
      }
      function gift({ open, tree, star, lights }) {
        at(150, 137, 0, active, active, () => {
          oval(0, 1, 41, 4, '#57344126')
          // Grow the tree out of the present before turning on the lights.
          at(0, -18, 0, tree, tree, () => {
            path('M-5 1 V-27 H5 V1Z', '#92553e', ink, 1.8)
            for (let j = 0; j < 3; j++) {
              const w = 35 - 7 * j
              at(0, -4 - 19 * j, 0, w / 35, 1, () => {
                path('M0 -42 Q-10 -20 -35 -5 Q-32 1 -22 0 Q-13 6 -6 1 Q0 7 9 2 Q16 6 24 0 Q32 3 35 -5 Q12 -18 0 -42Z',
                  grad(-30, 4, '#79db8b', '#2aaa75', '#126653'), '#174c3c', 2.1)
                path('M-33 -5 Q-24 -1 -20 -5 Q-11 1 -6 -4 Q0 1 8 -3 Q17 1 21 -5 Q27 -1 33 -5',
                  null, '#edfcf3', 2.7)
                path('M-24 -13 Q-1 2 23 -13', null, '#ffd15e', 2.1)
              })
              for (let n = 0; n < 5; n++) {
                const x = (n - 2) * w * .31
                const y = -12 - j * 19 - (n - 2) ** 2 * 1.4
                const [rim, tint, core] = colors[(j * 2 + n) % 4]
                const power = lights * (.78 + .22 * Math.sin(p * 38 + n + 2 * j))
                if (power > 0) glow(g, x, y, 10 * power, tint)
                oval(x, y, 2.6 + power, 2.9 + power, lights > .25 ? core : tint, rim, 1.3)
                oval(x - .8, y - 1, .85, .85, 'white')
              }
            }
          })
          path('M-25 -25 H25 V-4 Q25 0 21 0 H-21 Q-25 0 -25 -4Z', grad(-25, 1, '#bb2543', '#ff605a'), ink, 1.8)
          path('M-5 -25 H5 V-1 H-5Z', '#ffda5d', '#c47a25', 1.3)
          for (const s of [-1, 1]) {
            oval(15 * s, -10, 3.1, 2.5, cream)
            for (const j of [-1, 0, 1]) oval(15 * s + 3 * j, -15 + Math.abs(j), 1.35, 1.5, cream)
          }
          at(0, -25 - 42 * hop(open), -.4 * open, 1 - open, 1 - open, () => {
            path('M-28 -10 H28 V0 H-28Z', '#f14a51', ink)
            path('M-5 -10 H5 V0 H-5Z', '#ffe381', ink, 1.2)
            path('M0 -10 C-36 -7 -18 -36 0 -13 C19 -36 33 -8 0 -10Z', '#ffce45', ink)
            oval(0, -12, 5, 5, '#ffe683', ink, 1.3)
          })
          if (star > 0) {
            const y = -47 - 60 * star
            glow(g, 0, y, 19 * star, '#ffcf47')
            effect({ kind: 'star', x: 0, y, size: 1.28 * star, angle: (1 - star) * tau })
          }
        })
      }
      function effect({ kind, x, y, size, angle }) {
        at(x, y, angle, size, size, () => {
          switch (kind) {
            case 'sleep':
              path('M-6 -6 H5 L-5 6 H7', null, '#544075', 5.6)
              path('M-6 -6 H5 L-5 6 H7', null, '#fff9d5', 2.8)
              break
            case 'heart':
              path('M0 9 C-21 -4 -5 -16 0 -6 C5 -16 21 -4 0 9Z', pink, '#a13748')
              oval(-5, -5, 2.1, 1.6, '#ffddd8')
              break
            case 'star':
              path('M0 -11 L3 -4 L10 -3 L5 2 L6 9 L0 6 L-7 9 L-5 2 L-10 -3 L-3 -4Z', '#ffe36b', '#a7561d')
              oval(-2, -2, 1.5, 1.5, 'white')
              break
            case 'bubble':
              oval(0, 0, 12, 12, grad(-12, 12, '#c7faffbc', '#bbdaff48', '#ffa8ee9e'), '#66b0d8', 1.5)
              path('M-8 -4 Q-6 -9 -1 -9 M5 7 L7 5', null, 'white', 2.2)
              oval(-8, 1, 1.3, 1.3, 'white')
              break
            case 'drop':
              path('M0 -9 Q12 7 0 8 Q-11 7 0 -9Z', '#88def6', '#276796', 1.4)
              oval(-1.5, 2.5, 1.3, 2, 'white')
              break
            case 'strain':
              path('M-10 3 L-2 6 L-5 -7 L4 1 L9 -9', null, '#b04632', 5)
              path('M-10 3 L-2 6 L-5 -7 L4 1 L9 -9', null, '#ffdf61', 2.4)
              break
            case 'alarm':
              path('M-2 3 L-5 -10 Q0 -16 5 -10 L2 3Z', '#ff7050', ink)
              oval(0, 9, 3, 3, '#ff7050', ink)
              break
            case 'crumb': oval(0, 0, 2.8, 2.8, '#be7744', ink, 1.4); break
            case 'milk': oval(0, 0, 2.9, 4.4, 'white', '#8ebed0', 1.4); break
          }
        })
      }
      g.save()
      g.lineCap = g.lineJoin = 'round'
      if (scene.sky != null) {
        for (const cue of fireworks) skyBurst(g, scene.sky, cue)
      }
      if (scene.gift) {
        const ms = p * games.christmas.ms
        skyBurst(g, ms, [3600, 35, 32, 24, 0])
        skyBurst(g, ms, [3950, 265, 32, 24, 1, 'heart'])
        snow(true)
      }
      if (scene.name === 'party') balloons()
      if (scene.guest && portraits) drawGuest(scene.guest)
      actors.forEach(drawDog)
      if (scene.guest?.ball) playBall(scene.guest.ball)
      if (scene.guest?.butterfly) flutter(scene.guest.butterfly)
      if (scene.star) meteor(scene.star)
      if (scene.name === 'spring') blossom()
      if (scene.snowman) snow(false)
      if (scene.spell) magic(scene.spell)
      if (scene.gift) gift(scene.gift)
      if (scene.name === 'party') confetti()
      if (scene.name === 'tug' && active > .3) rope(actors[0].jaw, actors[1].jaw)
      if (scene.duck) duck(scene.duck)
      if (scene.cloud) cloud(scene.cloud)
      if (scene.treat && scene.treat.size > 0) {
        swirl(scene.treat)
        const { bite, jaw } = actors.find(dog => dog.id === scene.treat.eater)
        if (bite > .8 && jaw.y > 134 - scene.treat.size * 34) {
          oval(jaw.x, jaw.y, 6.5, 4, '#552520', ink, 1.2)
          oval(jaw.x, jaw.y + 2, 4, 1.6, pink)
        }
      }
      if (scene.quilt) at(150, 139, 0, scene.quilt, scene.quilt, () => {
        path('M-74 1 Q-86 -3 -75 -19 Q0 -9 75 -19 Q86 -3 74 1 Q0 6 -74 1Z',
          grad(-18, 4, '#d9cbff', '#9281cc'), '#543665')
        path('M-76 -21 Q0 -11 76 -21 Q82 -18 77 -13 Q0 -3 -77 -13 Q-82 -18 -76 -21Z',
          '#fff2cc', '#543665', 1.6)
        for (let j = -3; j <= 3; j++) {
          effect({ kind: 'star', x: j * 21, y: -2 - j * j * .43, size: .46, angle: j * .18 })
        }
      })
      scene.effects.forEach(effect)
      g.restore()
    }

    // One scene clock, two independently positioned actors. All coordinates are
    // logical pixels on a 300 × 148 stage. The extra games use the parts atlas.
    function createShow(random = Math.random, demo = false, includeGames = true) {
      let lead = demo || random() < .5 ? 'blue' : 'yellow'
      let first = true, round = 0, start = 0, game = demo || random() < .5 ? 'pass' : 'chase'
      const queue = []
      // Shuffle without replacement. Leave the gag out of the opening round.
      let bag = []
      function pickGame() {
        if (!bag.length) {
          bag = Object.keys(games).filter(key => key !== 'poop' && !games[key].guest)
          bag.push('story')
          for (let j = bag.length - 1; j > 0; j--) {
            const k = Math.floor(random() * (j + 1))
            ;[bag[j], bag[k]] = [bag[k], bag[j]]
          }
          if (first) {
            for (const opening of ['fireworks', 'story']) {
              bag.unshift(...bag.splice(bag.indexOf(opening), 1))
            }
          }
          bag.splice(2 + Math.floor(random() * (bag.length - 2)), 0, 'poop')
        }
        const key = bag.shift()
        add(key, choices[key].ms)
      }
      const span = (a, b) => a + Math.round(random() * (b - a))
      const add = (name, ms) => queue.push({ name, ms })
      function plan() {
        const arriveTogether = first && !demo && random() < .34
        if (first) add('arrive', arriveTogether ? 560 : 900)
        if (!arriveTogether) add('solo', demo ? 1250 : span(5000, 10500))
        add('join', 1050)
        add('hello', demo ? 850 : 1450)
        if (includeGames) pickGame()
        add(game, game === 'pass' ? 3600 : 4200)
        if (includeGames) pickGame()
        add('together', demo ? 900 : span(3200, 7300))
        add('leave', 1100)
        first = false
      }
      const range = u => Math.max(0, Math.min(1, u))
      const ease = u => { const q = range(u); return q * q * (3 - 2 * q) }
      const arch = u => 4 * range(u) * (1 - range(u))
      const other = id => id === 'yellow' ? 'blue' : 'yellow'
      const side = id => id === 'blue' ? -1 : 1
      plan()
      return function sample(time) {
        while (time >= start + queue[0].ms) {
          start += queue.shift().ms
          if (!queue.length) {
            lead = other(lead)
            round++
            game = game === 'pass' ? 'chase' : 'pass'
            plan()
          }
        }
        const { name, ms } = queue[0]
        const t = time - start, p = t / ms
        if (Object.hasOwn(choices, name)) return interaction(name, t, round)
        const friend = other(lead)
        const scene = { name, round, actors: [], delay: 33, label: '' }
        const addDog = (id, x, pose = 'idle', lift = 0, direction = 1, clock = time, size = 1) => {
          // Ease into the corner at ground level with room for both ear tips.
          const scale = Math.min(size, x / 58, (300 - x) / 58)
          scene.actors.push({ id, x, pose, lift, direction, clock, scale })
        }
        function enter(id, target, progress) {
          const s = side(id), u = range(progress)
          const edge = 150 + s * 142
          addDog(id, edge + (target - edge) * (1 - (1 - u) ** 1.55),
            u < .90 ? 'running_tool' : 'greeting', 22 * arch(u), -s, t, ease(u / .49))
        }
        switch (name) {
          case 'arrive':
            enter(lead, 150, p)
            break
          case 'solo':
            addDog(lead, 150, t < 930 ? 'greeting' : ms - t < 900 ? 'waiting_approval' : 'idle', 0, 1, t)
            scene.delay = t < 930 || ms - t < 900 ? 33 : 100
            break
          case 'join': {
            const s = side(lead)
            addDog(lead, 150 + s * 57 * ease((p - .12) / .68),
              p < .16 ? 'waiting_approval' : p < .76 ? 'running_tool' : 'greeting',
              7 * arch((p - .12) / .68), s, t)
            enter(friend, 150 - s * 57, p)
            scene.label = '来啦！'
            break
          }
          case 'hello':
            for (const id of [lead, friend]) {
              const offset = id === lead ? 0 : 170
              addDog(id, 150 + side(id) * (57 - 13 * arch(p)), t < offset ? 'idle' : 'greeting',
                5 * arch((t - offset) / 500), 1, Math.max(0, t - offset))
            }
            scene.heart = { x: 150, y: 33 - 20 * p, size: 11 * arch(p) }
            break
          case 'pass': {
            // Four ballistic arcs. Each landing belongs to a different paw.
            const k = p * 4, u = k % 1
            const from = (Math.floor(k) % 2 ? -1 : 1) * side(lead)
            const span = 38
            scene.ball = { x: 150 + from * span * (1 - 2 * u), y: 117 - 79 * arch(u),
              spin: 4 * k, size: 10 * Math.min(1, k * 6, (4 - k) * 6) }
            for (const id of [lead, friend]) {
              const s = side(id)
              const sinceTouch = s === from ? u : u + 1
              const near = s === from ? 1 - u : u
              const impulse = arch(sinceTouch / .58)
              addDog(id, 150 + s * (71 - 13 * near ** 2),
                sinceTouch < .57 ? 'greeting' : 'waiting_approval',
                10 * impulse, -1, sinceTouch * 900)
            }
            scene.label = '接住！'
            break
          }
          case 'chase': {
            // Both chase the ball. It pops over their heads at each turn.
            const k = p * 2, u = k % 1
            const dir = side(lead)
            const center = 150 + dir * 50 * Math.sin(2 * Math.PI * u)
            const turn = u > .25 && u < .75 ? -dir : dir
            const ballX = 150 + dir * 134 * Math.sin(2 * Math.PI * u)
            const ballY = 122 - 106 * arch((u - .25) / .5)
            scene.ball = { x: ballX, y: Math.min(ballY, 122 - 25 * arch((u * 4) % 1)),
              spin: 9 * k, size: 10 * Math.min(1, p * 22, (1 - p) * 22) }
            for (const id of ['yellow', 'blue']) {
              const s = side(id)
              const lift = 3 * arch((u * 3 + (s > 0 ? .35 : 0)) % 1)
              addDog(id, center + s * (49 + 8 * (1 - Math.abs(Math.sin(2 * Math.PI * u)))),
                'running_tool', lift, turn, t + (s > 0 ? 180 : 0))
            }
            scene.label = '快跟上！'
            break
          }
          case 'together':
            addDog(lead, 150 + side(lead) * 57, t < 750 ? 'done' : 'idle', 0, 1, t)
            addDog(friend, 150 + side(friend) * 57, t >= 170 && t < 920 ? 'done' : 'idle', 0, 1, t < 170 ? t : t - 170)
            scene.delay = 90
            break
          case 'leave': {
            const s = side(lead)
            addDog(lead, 150 + s * (57 + 85 * p ** 1.35), 'running_tool', 17 * arch(p), s, t, ease((1 - p) / .56))
            const u = range((p - .32) / .68)
            addDog(friend, 150 - s * 57 * (1 - ease(u)), u <= 0 || u >= .94 ? 'idle' : 'running_tool',
              5 * arch(u), s, t)
            break
          }
        }
        return scene
      }
    }

    function drawShow(canvas, images, scene) {
      const ctx = canvas.getContext('2d')
      ctx.setTransform(canvas.width / 300, 0, 0, canvas.height / 148, 0, 0)
      ctx.clearRect(0, 0, 300, 148)
      ctx.imageSmoothingQuality = 'high'
      if (images.parts && Object.hasOwn(games, scene.name)) {
        drawInteraction(ctx, images.parts, scene, images.guest)
        return
      }
      if (scene.celebration != null) {
        const isDone = scene.name === 'done'
        skyBurst(ctx, scene.celebration, [0, 43, 34, 26, isDone ? 0 : 1, isDone ? undefined : 'heart'])
        skyBurst(ctx, scene.celebration, [180, 257, 34, 26, isDone ? 2 : 1])
      }
      for (const actor of scene.actors) {
        const { id, x, lift, pose = 'idle', direction = 1, clock = 0, scale = 1 } = actor
        const row = previewSequence.findIndex(item => item.state === pose)
        const frame = Math.floor(Math.max(0, clock) / yorkieTiming[pose]) % 6
        const size = id === 'blue' ? 110 : 116
        ctx.save()
        ctx.translate(x, id === 'blue' ? 142 : 138)
        ctx.scale(direction * scale, scale)
        ctx.fillStyle = 'rgba(80,44,24,.12)'
        ctx.beginPath()
        ctx.ellipse(0, -6, 31 - lift * .48, 4, 0, 0, Math.PI * 2)
        ctx.fill()
        if (images.motion && Object.hasOwn(motionRows, pose)) {
          // Two horizontal strips per cycle and six strips per dog.
          const k = Math.floor(4 * Math.max(0, clock) / yorkieTiming[pose]) % 24
          const y = (id === 'blue' ? 0 : 6) + motionRows[pose] * 2 + Math.floor(k / 12)
          const cell = images.motion.width / 12
          ctx.drawImage(images.motion, k % 12 * cell, y * cell, cell, cell, -size / 2, -size - lift, size, size)
        } else {
          ctx.drawImage(images[id], frame * 256, row * 256, 256, 256, -size / 2, -size - lift, size, size)
        }
        ctx.restore()
      }
      if (scene.heart) {
        const { x, y, size } = scene.heart
        ctx.save(); ctx.translate(x, y); ctx.scale(size / 10, size / 10)
        ctx.fillStyle = '#ff7488'
        ctx.strokeStyle = '#993e46'
        ctx.lineWidth = 1.6
        const heart = new Path2D('M0 9 C-21 -4 -5 -16 0 -6 C5 -16 21 -4 0 9Z')
        ctx.fill(heart); ctx.stroke(heart); ctx.restore()
      }
      if (scene.ball) {
        const { x, y, size, spin } = scene.ball
        ctx.save()
        ctx.translate(x, y); ctx.rotate(spin); ctx.scale(size / 10, size / 10)
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, 2 * Math.PI)
        ctx.fillStyle = '#fc7350'; ctx.fill()
        ctx.strokeStyle = '#77372a'; ctx.lineWidth = 1.8; ctx.stroke()
        ctx.strokeStyle = '#fff3c2'; ctx.lineWidth = 2.6
        ctx.stroke(new Path2D('M-6 -5 Q1 0 -6 5 M6 -5 Q-1 0 6 5'))
        ctx.restore()
      }
    }

    // Agent activity pauses the game without advancing the scene or changing
    // who is present. A dog halfway offstage steps out of the status tableau.
    function focusScene(scene, pose, elapsed) {
      const visible = scene.actors.filter(dog => dog.scale > .48)
      const cast = visible.length ? visible : scene.actors.slice(0, 1)
      const celebrate = (pose === 'done' || pose === 'greeting') && elapsed < 1830
      return {
        name: pose, label: '', delay: celebrate || Object.hasOwn(motionRows, pose) ? 33 : Math.min(120, yorkieTiming[pose] || 100),
        ...(celebrate && { celebration: elapsed }),
        actors: cast.map(({ id }, index) => ({
          id, pose, lift: 0, direction: 1, clock: elapsed + (pose === 'waiting_approval' ? 0 : 160 * index),
          x: cast.length === 1 ? 150 : id === 'yellow' ? 205 : 95,
        })),
      }
    }

    function useReducedMotion() {
      const [reduced, setReduced] = React.useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      React.useEffect(() => {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)')
        const update = () => setReduced(media.matches)
        media.addEventListener('change', update)
        return () => media.removeEventListener('change', update)
      }, [])
      return reduced
    }

    function GamePicker({ playing, onPlay }) {
      const [selected, select] = React.useState(null)
      const [failed, setFailed] = React.useState(false)
      const reduced = useReducedMotion()
      if (!playing || reduced || failed) return React.createElement('p', { className: 'agentPetStudio__meta' },
        failed ? '请检查小狗动画资源是否完整。' : '已暂停双犬玩耍。请检查动画和系统减少动态效果设置。')
      return React.createElement('div', { className: 'agentPetStudio__preview' },
        React.createElement('p', { className: 'agentPetStudio__meta' }, '点「连播小剧场」看月饼和布丁轮流玩，最后一起亲亲。'),
        React.createElement('div', { className: 'agentPetStudio__choices agentPetStudio__games', role: 'group', 'aria-label': '玩耍互动' },
          Object.entries(choices).map(([key, game]) => React.createElement('button', {
            key, type: 'button', 'data-game': key, 'aria-pressed': selected?.name === key,
            onClick: () => select({ name: key }),
          }, game.title))),
        selected && React.createElement('div', { className: 'agentPetStudio__game', role: 'img',
          'aria-label': choices[selected.name].title },
          React.createElement(YorkieShow, { pose: 'idle', request: selected, onFailed: setFailed })),
        selected && React.createElement('div', { className: 'agentPetStudio__choices' },
          React.createElement('button', { type: 'button', onClick: () => select(null) }, '收起预览'),
          onPlay && React.createElement('button', { type: 'button', className: 'agentPetStudio__previewButton',
            onClick: () => onPlay(selected) }, '在桌宠上播放一次')))
    }

    function YorkieShow({ pose, onCaption, onFailed, paused, request, onEnd, moved }) {
      const canvas = React.useRef(null)
      const track = React.useRef(null)
      const requestClock = React.useRef(null)
      const winkAge = React.useRef(Infinity)
      const [images, setImages] = React.useState(null)
      React.useEffect(() => {
        let live = true
        const frames = {}
        Promise.all(['blue', 'yellow', 'parts', 'motion', 'guest'].map(id => {
          const image = new Image()
          frames[id] = image
          image.src = '/api/agent-pet/avatar?dog=' + id + '&v=5'
          if (id === 'motion') return image.decode().catch(() => { delete frames.motion })
          return image.decode()
        })).then(() => {
          if (live) setImages(frames)
        }).catch(() => { if (live) onFailed(true) })
        return () => { live = false }
      }, [onFailed])

      React.useEffect(() => {
        if (!images) return undefined
        if (!track.current) track.current = { sample: createShow(), time: 0 }
        const clock = track.current
        const node = canvas.current
        if (requestClock.current?.request !== request) requestClock.current = { request, time: 0 }
        const chosen = requestClock.current
        let last = performance.now(), elapsed = 0, timer, lastCaption
        function paint() {
          clearTimeout(timer)
          if (document.hidden) return
          const now = performance.now()
          const dt = Math.min(150, now - last)
          last = now
          if (!paused && pose === 'idle') {
            if (request) chosen.time += dt
            else clock.time += dt
          } else elapsed += dt
          const duration = request && choices[request.name].ms
          if (request && onEnd && chosen.time >= duration) {
            onEnd(null)
            return
          }
          const scene = request ? interaction(request.name, chosen.time % duration) : clock.sample(clock.time)
          const view = pose === 'idle' ? scene : focusScene(scene, pose, elapsed)
          const guest = node.parentNode.querySelector('[data-hit="guest"]')
          if (guest) {
            guest.hidden = !view.guest
            if (view.guest) guest.style.left = view.guest.x / 3 + '%'
          }
          if (!view.guest) winkAge.current = Infinity
          else if (!paused) winkAge.current += dt
          drawShow(node, images, wink(view, winkAge.current))
          node.dataset.scene = view.name
          node.dataset.cast = view.actors.map(dog => dog.id).concat(view.guest ? ['guest'] : []).join(' ')
          for (const id of ['blue', 'yellow']) {
            const actor = view.actors.find(item => item.id === id)
            const target = node.parentNode.querySelector('[data-hit="' + id + '"]')
            target.hidden = !actor || (actor.scale ?? 1) < .48
            if (actor) {
              target.style.left = (actor.x / 3) + '%'
              target.style.width = 33 * (actor.scale ?? 1) + '%'
            }
          }
          if (lastCaption !== view.label) {
            onCaption?.(view.label)
            lastCaption = view.label
          }
          if (!paused) timer = setTimeout(paint, view.delay)
        }
        function visibility() { last = performance.now(); paint() }
        paint()
        document.addEventListener('visibilitychange', visibility)
        return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visibility) }
      }, [images, pose, paused, onCaption, request, onEnd])

      return React.createElement(React.Fragment, null,
        React.createElement('canvas', { ref: canvas, width: 600, height: 296, 'aria-hidden': true }),
        React.createElement('span', { 'data-hit': 'blue', hidden: true }),
        React.createElement('span', { 'data-hit': 'yellow', hidden: true }),
        moved && React.createElement('span', {
          'data-hit': 'guest', hidden: true, title: '点一下，眨眨眼',
          onClick: event => {
            event.stopPropagation()
            if (!moved.current && !paused) winkAge.current = 0
          },
        }))
    }

    function PetOverlay(props) {
      // Older shells expose the pending map, 0.3 exposes a unified session map.
      const selected = props.useSessions?.(sessions => sessions.current)
      const useStatus = props.useSessionStatus || props.useSessionPendingInteraction
      const pending = useStatus?.(snapshot => props.useSessionStatus
        ? Boolean(selected && snapshot.get(selected)?.pendingInteraction)
        : pendingForCurrent(snapshot, selected))
      const store = usePetData(450)
      const data = store.data
      const setData = store.setData
      const hiddenState = React.useState(false)
      const hidden = hiddenState[0]
      const setHidden = hiddenState[1]
      const positionState = React.useState({ right: 24, bottom: 24 })
      const position = positionState[0]
      const setPosition = positionState[1]
      const [greeting, setGreeting] = React.useState(false)
      const [resting, setResting] = React.useState(false)
      const [taps, setTaps] = React.useState(0)
      const [caption, setCaption] = React.useState('')
      const [request, setRequest] = React.useState(null)
      const [failed, setFailed] = React.useState(false)
      const reduced = useReducedMotion()
      const moved = React.useRef(false)
      const studioState = React.useState(false)
      const studioOpen = studioState[0]
      const setStudioOpen = studioState[1]
      const drag = React.useRef(null)
      const adoptedRevision = React.useRef(null)

      const prefs = data && data.prefs
      const isDog = data?.pet?.source === 'builtin'
      const automatic = isDog && data.pet.id === 'auto'
      const motion = prefs?.animations !== false && !reduced
      const show = automatic && motion && !failed
      React.useEffect(() => {
        if (!automatic || hidden) { setFailed(false); setCaption('') }
        if (!show || hidden) setRequest(null)
      }, [automatic, show, hidden])
      const rawState = pending ? 'waiting_approval' : data?.event?.state || 'idle'
      const canGreet = isDog && !hidden && rawState === 'idle'
      const closeStudio = React.useCallback(() => setStudioOpen(false), [])
      const lastDog = React.useRef(null)
      const lastTap = React.useRef(0)
      React.useEffect(() => {
        setResting(false)
        const fresh = (!automatic && lastDog.current !== data?.pet?.revision) || lastTap.current !== taps
        lastDog.current = data?.pet?.revision
        lastTap.current = taps
        setGreeting(canGreet && fresh)
        if (!canGreet) return undefined
        const settle = setTimeout(() => setGreeting(false), 1860)
        let wake, nap
        function sleep() {
          setResting(true)
          if (show) wake = setTimeout(() => {
            setResting(false)
            nap = setTimeout(sleep, 60000)
          }, 16000)
        }
        if (!request) nap = setTimeout(sleep, 60000)
        return () => { clearTimeout(settle); clearTimeout(nap); clearTimeout(wake) }
      }, [canGreet, automatic, show, data?.pet?.revision, data?.event?.timestamp, taps, request])
      // 只在 revision 变化时采纳服务端偏好——否则 450ms 的轮询会把用户
      // 正在拖拽的位置反复覆盖回去。自己写入时 revision 也会变，但那时
      // 本地状态已经等于服务端值，采纳是个空操作。
      React.useEffect(() => {
        if (!prefs || adoptedRevision.current === prefs.revision) return
        adoptedRevision.current = prefs.revision
        setPosition({ right: prefs.right, bottom: prefs.bottom })
        setHidden(prefs.hidden === true)
      }, [prefs])

      function persist(patch) {
        writePrefs(patch).then((next) => {
          if (!next) return
          adoptedRevision.current = next.revision
          setData((previous) => (previous ? { ...previous, prefs: next } : previous))
        })
      }

      React.useEffect(() => {
        function move(event) {
          if (!drag.current) return
          if (!moved.current && Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) < 5) return
          moved.current = true
          const nextRight = Math.max(8, Math.min(window.innerWidth - drag.current.width - 8, drag.current.right - (event.clientX - drag.current.x)))
          const nextBottom = Math.max(8, Math.min(window.innerHeight - drag.current.height - 8, drag.current.bottom - (event.clientY - drag.current.y)))
          setPosition({ right: nextRight, bottom: nextBottom })
        }
        // 松手才落盘，拖拽过程中不写——否则一次拖动会产生上百次写入。
        function end() {
          if (!drag.current) return
          drag.current = null
          if (!moved.current) return
          setPosition((current) => {
            persist({ right: current.right, bottom: current.bottom })
            return current
          })
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', end)
        window.addEventListener('pointercancel', end)
        return () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', end)
          window.removeEventListener('pointercancel', end)
        }
      }, [])

      function setHiddenPersisted(next) {
        setHidden(next)
        persist({ hidden: next })
      }

      if (hidden) {
        return React.createElement('button', {
          className: 'agentPetRestore',
          style: position,
          onClick: () => setHiddenPersisted(false),
          'aria-label': '显示宠物',
          title: '显示宠物',
        }, '🐾')
      }

      if (!data) return null
      const pose = canGreet && greeting ? 'greeting' : canGreet && resting ? 'resting' : rawState
      const label = pending ? '等你确认一下' : pose === 'greeting' ? '嗨！' :
        pose === 'resting' ? '眯一会儿…' : show && pose === 'idle' && caption ? caption : data.event.label
      const name = data.pet.name
      const revision = data?.pet?.revision || 'default'

      const sheet = data?.pet?.sheet
      const studio = studioOpen
        ? React.createElement(PetStudio, {
          choices: data.choices, motion: prefs?.animations,
          generation: data?.generation,
          petName: name,
          petDescription: data?.pet?.description,
          petStyle: data?.pet?.style,
          sheet,
          revision,
          onClose: closeStudio,
          onPlay: show && rawState === 'idle' ? choice => {
            setGreeting(false)
            setResting(false)
            setRequest(choice)
            closeStudio()
          } : undefined,
          onUpdated: (payload) => {
            if (payload?.pet) setData((previous) => (previous ? { ...previous, pet: payload.pet } : previous))
            store.refresh()
          },
        })
        : null

      const width = show ? 300 : automatic || data.pet.id === 'duo' ? 192 : 168
      const bodyStyle = show ? { width: '100%', aspectRatio: '300/148', animation: 'none' }
        : spriteStyle(sheet, pose, revision, 128, motion)

      return React.createElement(React.Fragment, null, studio, React.createElement('section', {
        className: `agentPet agentPet--${stateClass[rawState] || 'idle'}${motion ? '' : ' agentPet--still'}${show ? ' agentPet--show' : ''}`,
        style: { ...position, width: `min(${width}px, 100vw - 16px)`,
          right: `min(${position.right}px, max(8px, 100vw - ${width + 8}px))`,
          bottom: `min(${position.bottom}px, max(8px, 100vh - 188px))` },
        'aria-live': 'polite',
        onPointerDown: (event) => {
          if (event.button !== 0 || event.target.closest('button')) return
          moved.current = false
          const box = event.currentTarget.getBoundingClientRect()
          drag.current = { x: event.clientX, y: event.clientY, width: box.width, height: box.height,
            right: window.innerWidth - box.right, bottom: window.innerHeight - box.bottom }
        },
      },
      React.createElement('button', {
        className: 'agentPet__hide',
        onClick: () => setHiddenPersisted(true),
        'aria-label': '隐藏宠物',
        title: '隐藏宠物',
      }, '×'),
      React.createElement('button', {
        className: 'agentPet__studio',
        onClick: () => setStudioOpen(true),
        'aria-label': '打开宠物工作室',
        title: '打开宠物工作室',
      }, '🎨'),
      (!prefs || prefs.showBubble !== false)
        ? React.createElement('div', { className: 'agentPet__bubble' }, label)
        : null,
      React.createElement('div', {
        className: 'agentPet__body',
        role: canGreet ? 'button' : 'img',
        tabIndex: canGreet ? 0 : undefined,
        title: canGreet ? '轻点打招呼，拖动换位置' : undefined,
        onClick: () => { if (canGreet && !moved.current) setTaps(n => n + 1) },
        onKeyDown: event => {
          if (canGreet && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            setTaps(n => n + 1)
          }
        },
        'aria-label': `${name}，${label}`,
        style: bodyStyle,
      },
        show ? React.createElement(YorkieShow, {
          pose, onCaption: setCaption, onFailed: setFailed, paused: studioOpen, request, onEnd: setRequest, moved,
        }) : null,
        React.createElement('span', { className: 'agentPet__spark agentPet__spark--one' }, '✦'),
        React.createElement('span', { className: 'agentPet__spark agentPet__spark--two' }, '·'),
        rawState === 'running_tool' ? React.createElement('span', { className: 'agentPet__tool' }, '⚙') : null),
      isDog ? null : React.createElement('strong', { className: 'agentPet__name' }, name)))
    }

    function apply(ctx) {
      const css = `
        .agentPet,.agentPetRestore{position:fixed;z-index:70;pointer-events:auto;box-sizing:border-box}
        .agentPet{width:168px;display:flex;flex-direction:column;align-items:center;cursor:grab;user-select:none;touch-action:none;filter:drop-shadow(0 10px 18px rgba(35,27,65,.18))}
        .agentPet:active{cursor:grabbing}.agentPet__body{position:relative;display:grid;place-items:center;transform-origin:50% 90%}
        .agentPet__bubble{max-width:160px;margin-bottom:-5px;padding:7px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l1) 75%,#8d7cff);border-radius:13px 13px 13px 4px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,#ece8ff);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.25;text-align:center;white-space:nowrap}
        .agentPet__name{margin-top:-5px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 86%,#8d7cff);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650}.agentPet__hide,.agentPet__studio{position:absolute;z-index:1;top:4px;width:22px;height:22px;border:0;border-radius:50%;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0;transition:opacity .15s;font-size:11px;line-height:1;display:grid;place-items:center}.agentPet__hide{right:0}.agentPet__studio{left:0}.agentPet:hover .agentPet__hide,.agentPet:hover .agentPet__studio,.agentPet__hide:focus-visible,.agentPet__studio:focus-visible{opacity:1}
        .agentPet__spark{position:absolute;color:#8d7cff;opacity:0}.agentPet__spark--one{left:4px;top:8px}.agentPet__spark--two{right:5px;top:23px}.agentPet__tool{position:absolute;right:2px;bottom:5px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#7565ed;color:white;font-size:15px}
        .agentPet--idle .agentPet__body{animation:petBreathe 2.7s ease-in-out infinite}.agentPet--thinking .agentPet__body{animation:petThink 1.1s ease-in-out infinite}.agentPet--thinking .agentPet__spark{animation:petSpark 1.3s ease-in-out infinite}.agentPet--thinking .agentPet__spark--two{animation-delay:.45s}.agentPet--working .agentPet__body{animation:petWork .55s ease-in-out infinite alternate}.agentPet--working .agentPet__tool{animation:petSpin 1.2s linear infinite}.agentPet--waiting .agentPet__body{animation:petWait .8s ease-in-out infinite alternate}.agentPet--waiting .agentPet__bubble{border-color:#f0a64f;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,#fff1d2)}.agentPet--done .agentPet__body{animation:petDone .7s ease-out 2}.agentPet--error .agentPet__body{animation:petError .35s ease-in-out 3}.agentPet--error .agentPet__bubble{border-color:#e36778;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,#ffe2e7)}
        .agentPet--show,.agentPet--show .agentPet__body{pointer-events:none}
        .agentPet--show .agentPet__body{overflow:hidden}
        .agentPet--show canvas{position:absolute;inset:0;width:100%;height:100%}
        .agentPet--show [data-hit]{position:absolute;pointer-events:auto;top:18%;bottom:4%;width:33%;transform:translateX(-50%);border-radius:40%}
        .agentPet--show [data-hit=guest]{left:50%;top:6%;width:24%}
        .agentPet--show .agentPet__bubble,.agentPet--show button{pointer-events:auto}
        .agentPet--show button{transition:opacity .15s .65s}
        .agentPet--show:hover button{transition-delay:0s}
        .agentPet--show .agentPet__studio{left:17%}.agentPet--show .agentPet__hide{right:17%}
        .agentPetRestore{width:42px;height:42px;border:1px solid var(--dsw-alias-border-l1);border-radius:50%;background:var(--dsw-alias-bg-layer-1);cursor:pointer;box-shadow:0 8px 18px rgba(35,27,65,.15);font-size:18px}
        @keyframes petBreathe{50%{transform:translateY(-3px) scale(1.015)}}@keyframes petThink{25%{transform:rotate(-3deg) translateY(-2px)}75%{transform:rotate(3deg) translateY(-4px)}}@keyframes petWork{to{transform:translateY(-5px) scaleX(1.025)}}@keyframes petWait{to{transform:translateY(-7px)}}@keyframes petDone{40%{transform:translateY(-18px) scale(1.05)}70%{transform:translateY(0) scaleX(1.1) scaleY(.9)}}@keyframes petError{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}@keyframes petSpark{45%{opacity:1;transform:translateY(-6px) scale(1.25)}100%{opacity:0;transform:translateY(-12px)}}@keyframes petSpin{to{transform:rotate(360deg)}}
        .agentPetStudio{position:fixed;inset:0;pointer-events:auto;z-index:80;display:grid;place-items:center;padding:20px;background:rgba(28,22,52,.42);backdrop-filter:blur(2px)}
        .agentPetStudio__card{box-sizing:border-box;width:min(420px,100%);max-height:calc(100vh - 40px);overflow:auto;display:flex;flex-direction:column;gap:12px;padding:18px 20px 20px;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 24px 60px rgba(28,22,52,.28)}
        .agentPetStudio__form{display:flex;flex-direction:column;gap:12px}
        .agentPetStudio__head{display:flex;align-items:center;justify-content:space-between}.agentPetStudio__head h2{margin:0;font-size:15px;font-weight:680}
        .agentPetStudio__close{width:26px;height:26px;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-secondary);font-size:17px;cursor:pointer}.agentPetStudio__close:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 80%,#8d7cff)}
        .agentPetStudio__preview{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px dashed var(--dsw-alias-border-l1);border-radius:12px}
        .agentPetStudio__live{display:flex;align-items:center;gap:14px;min-height:116px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 84%,#ece8ff)}
        .agentPetStudio__liveStage{flex:0 0 118px;min-height:112px;display:grid;place-items:center;overflow:visible}
        .agentPetStudio__liveCopy{min-width:0;display:flex;flex:1;flex-direction:column;align-items:flex-start;gap:6px}.agentPetStudio__liveCopy strong{font-size:13px;color:var(--dsw-alias-label-primary)}.agentPetStudio__liveCopy span{font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__previewButton{padding:7px 12px;border:0;border-radius:999px;background:#7565ed;color:#fff;font:inherit;font-size:12px;font-weight:620;cursor:pointer}.agentPetStudio__previewButton:hover{background:#6655dc}
        .agentPetStudio__frames{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
        .agentPetStudio__game{border-radius:12px;background:linear-gradient(155deg,#fff6df,#ffebdc)}
        .agentPetStudio__game canvas{display:block;width:100%;max-width:320px;height:auto;margin:auto}
        .agentPetStudio__choices{display:flex;gap:5px;flex-wrap:wrap}
        .agentPetStudio__choices.agentPetStudio__games{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
        .agentPetStudio__games.agentPetStudio__choices button{padding:7px 2px}
        @media(max-width:385px){.agentPetStudio__choices.agentPetStudio__games{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .agentPetStudio__games button{line-height:1.4}
        .agentPetStudio__games button[data-game=story],.agentPetStudio__games button[data-game=snuggle]{grid-column:span 2}
        .agentPetStudio__games button[data-game]:nth-child(-n+6):not([aria-pressed=true]){background:#ed649416;border-color:#ed649455}
        .agentPetStudio__choices button,.agentPetStudio__frames button{border:1px solid var(--dsw-alias-border-l1);background:transparent;color:inherit;border-radius:10px;padding:7px 9px;cursor:pointer;font:inherit;font-size:12px;overflow-wrap:anywhere}
        .agentPetStudio__frames button{display:grid;justify-items:center;font-size:11px;padding:5px 0;overflow:hidden}
        .agentPetStudio__choices button[aria-pressed=true],.agentPetStudio__frames button[aria-pressed=true]{border-color:#8d7cff;background:color-mix(in srgb,transparent 88%,#8d7cff)}
        .agentPetStudio__custom summary{font-size:13px;cursor:pointer}
        .agentPetStudio__custom>*+*{margin-top:10px}
        .agentPetStudio__previewButton:disabled{opacity:.6;cursor:default}
        @media(max-width:405px){.agentPetStudio__live{flex-direction:column;gap:4px}.agentPetStudio__liveCopy{align-items:center}.agentPetStudio__frames{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .agentPetStudio__previewNote{font-size:12px;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__external{border:1px solid var(--dsw-alias-border-l1);border-radius:11px;padding:10px 12px}
        .agentPetStudio__external summary{cursor:pointer;font-size:12px;font-weight:620;color:var(--dsw-alias-label-primary)}
        .agentPetStudio__external h4{margin:0;font-size:12px;font-weight:620;color:var(--dsw-alias-label-primary)}
        .agentPetStudio__external>*{margin-top:8px}
        .agentPetStudio__upload{padding:8px 16px;border:1px dashed #7565ed;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,#8d7cff);color:#5a49c9;font:inherit;font-size:13px;font-weight:620;cursor:pointer}
        .agentPetStudio__upload:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,#8d7cff)}
        .agentPetStudio__upload:disabled{opacity:.55;cursor:not-allowed}
        .agentPetStudio__manual{margin-top:10px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:8px}
        .agentPetStudio__manual summary{cursor:pointer;font-size:11px;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__manual>*{margin-top:8px}
        .agentPetStudio__gridRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__gridRow label{display:flex;align-items:center;gap:4px}
        .agentPetStudio__gridRow input{width:52px;padding:4px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
        .agentPetStudio__exported textarea{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2,transparent);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.45;resize:vertical}
        .agentPetStudio__exported ul{margin:8px 0 0;padding-left:18px;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__field input,.agentPetStudio__field textarea,.agentPetStudio__field select{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;resize:vertical}
        .agentPetStudio__field input:focus-visible,.agentPetStudio__field textarea:focus-visible,.agentPetStudio__field select:focus-visible{outline:2px solid #8d7cff;outline-offset:1px}
        .agentPetStudio__hint,.agentPetStudio__error,.agentPetStudio__notice,.agentPetStudio__meta{margin:0;font-size:12px;line-height:1.4}
        .agentPetStudio__hint{padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,#fff1d2);color:var(--dsw-alias-label-primary)}
        .agentPetStudio__error{color:#c9455a}.agentPetStudio__notice{color:#2f8f63}.agentPetStudio__meta{color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}
        .agentPetStudio__ghost,.agentPetStudio__primary{padding:8px 16px;border-radius:999px;font:inherit;font-size:13px;font-weight:620;cursor:pointer}
        .agentPetStudio__ghost{border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary)}
        .agentPetStudio__primary{border:0;background:#7565ed;color:#fff}
        .agentPetStudio__ghost:disabled,.agentPetStudio__primary:disabled{opacity:.55;cursor:not-allowed}
        .agentPetSettings{display:flex;flex-direction:column;gap:22px;max-width:520px}
        .agentPetSettings section{display:flex;flex-direction:column;gap:10px}
        .agentPetSettings h3{margin:0;font-size:14px;font-weight:680;color:var(--dsw-alias-label-primary)}
        .agentPetSettings__lead{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
        .agentPetSettings__row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px}
        .agentPetSettings__row span{display:flex;flex-direction:column;gap:2px}
        .agentPetSettings__row strong{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
        .agentPetSettings__row small{font-size:11px;color:var(--dsw-alias-label-secondary)}
        .agentPetSettings__row input[type=checkbox]{width:17px;height:17px;accent-color:#7565ed;cursor:pointer}
        .agentPetSettings .agentPetStudio__form{gap:12px;display:flex;flex-direction:column}
        @keyframes agentPetFrames{to{background-position-x:var(--agent-pet-strip)}}
        .agentPet--still *{animation:none!important;transition:none!important}
        @media(prefers-reduced-motion:reduce){.agentPet *,.agentPetStudio__form *{animation:none!important;transition:none!important}}
      `
      const style = document.createElement('style')
      style.textContent = css
      document.head.appendChild(style)
      ctx.effect(() => () => style.remove(), 'dsh-agent-pet: styles')
      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'agent-pet', order: 40, label: 'Agent Pet' },
        (props) => React.createElement(PetOverlay, props),
      ))
      // 设置页里的独立一页。slots.inject 在没有设置外壳的 profile 里会跳过，
      // 所以加这个不会让插件在别的场景下加载失败。
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: 'agent-pet', order: 60, label: '宠物' },
        () => React.createElement(PetSettings),
      ))
    }

    // The offline preview and tests use the same clock and renderer as DSH.
    exports.playtime = { createShow, focusScene, drawShow, games, choices, interaction, wink }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
