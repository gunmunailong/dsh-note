// DSH Web browser module. No node dependencies or remote scripts.
window.__ModuleLoader__.load({
  id: 'dsh-note',
  meta: () => ({ stylesheets: {} }),
  factory(require) {
    const { createElement: h, useEffect } = require('react')
    const key = 'dsh-note:v1'
    const colors = ['#ffce42', '#51d897', '#62afff', '#ff7885', '#b896ff']
    const labels = ['重点', '理解', '补充', '疑问', '研究']
    const source = '[data-text-interaction-source]'
    const anchor = '[data-chat-flow-key]'
    const uid = () =>
      Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
    const node = (tag, text = '', cls = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      el.className = cls
      return el
    }
    function button(label, fn, cls = '') {
      const el = node('button', label, cls)
      el.type = 'button'
      el.onclick = fn
      return el
    }
    function valid(n) {
      return (
        n &&
        [
          'id',
          'session',
          'quote',
          'body',
          'before',
          'after',
          'flow',
          'title',
        ].every((k) => typeof n[k] === 'string') &&
        n.quote.trim() &&
        n.session &&
        n.id &&
        Number.isInteger(n.offset) &&
        n.offset >= 0 &&
        Number.isInteger(n.color) &&
        !!colors[n.color] &&
        ['fill', 'line', 'pin'].includes(n.style) &&
        typeof n.star === 'boolean' &&
        Number.isFinite(n.time) &&
        Math.abs(n.time) < 8.64e15
      )
    }
    function read() {
      const data = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (!Array.isArray(data) || !data.every(valid))
        throw Error('批注数据格式错误')
      return data
    }
    function capture(session) {
      const sel = getSelection()
      if (!sel.rangeCount || sel.isCollapsed || !session) return
      const range = sel.getRangeAt(0)
      const start = range.startContainer
      const root = (
        start.nodeType === 1 ? start : start.parentElement
      )?.closest(source)
      if (!root || !root.contains(range.endContainer)) return
      const prefix = document.createRange()
      prefix.selectNodeContents(root)
      prefix.setEnd(range.startContainer, range.startOffset)
      const offset = prefix.toString().length,
        quote = range.toString(),
        text = root.textContent
      if (!quote.trim()) return
      return {
        id: uid(),
        session,
        quote,
        offset,
        body: '',
        color: 0,
        style: 'fill',
        star: false,
        time: Date.now(),
        title: document.title,
        flow: root.closest(anchor)?.dataset.chatFlowKey || '',
        before: text.slice(Math.max(0, offset - 36), offset),
        after: text.slice(offset + quote.length, offset + quote.length + 36),
      }
    }
    // Reconstruct DOM ranges after re-render. Refuse ambiguous matches.
    function locate(n, roots) {
      const matches = []
      for (const root of roots) {
        const flow = root.closest(anchor)?.dataset.chatFlowKey
        if (n.flow && flow !== n.flow) continue
        const t = root.textContent
        for (
          let i = t.indexOf(n.quote);
          i >= 0;
          i = t.indexOf(n.quote, i + 1)
        ) {
          const score =
            Number(t.slice(0, i).endsWith(n.before)) +
            Number(t.slice(i + n.quote.length).startsWith(n.after))
          matches.push({ root, i, score })
        }
      }
      matches.sort((a, b) => b.score - a.score)
      if (!matches.length || matches[1]?.score === matches[0].score) return
      const { root, i } = matches[0],
        walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const range = new Range()
      let pos = 0,
        started = false
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        const next = pos + t.length
        if (!started && next > i) {
          range.setStart(t, i - pos)
          started = true
        }
        if (started && next >= i + n.quote.length) {
          range.setEnd(t, i + n.quote.length - pos)
          return range
        }
        pos = next
      }
    }
    function apply(ctx) {
      let session = '',
        notes = [],
        pending,
        timer,
        frame,
        ranges = [],
        scope = '当前',
        filter = '',
        search = '',
        dialog
      const mount = node('div')
      mount.id = 'dsh-note-root'
      const shadow = mount.attachShadow({ mode: 'open' })
      const css = node(
        'style',
        `
        :host{color-scheme:light dark;font:14px/1.55 system-ui,sans-serif;color:CanvasText}
        *{box-sizing:border-box} button,input,select,textarea{font:inherit;color:inherit}
        button{border:none;background:transparent;padding:6px 9px;border-radius:8px;cursor:pointer}
        button:hover,.active{background:light-dark(#d9f3ef,#174d46)}
        .main{background:#08796b!important;color:white}.danger{color:light-dark(#b32035,#ff9999)}
        aside,dialog,.toast,.hint{background:Canvas;color:CanvasText;border:1px solid #8885;border-radius:16px;box-shadow:0 10px 45px #0002}
        aside{position:fixed;right:14px;top:58px;bottom:16px;z-index:100002;width:min(385px,95vw);padding:18px;display:flex;flex-direction:column;gap:10px}
        dialog{padding:21px;width:min(460px,94vw)}dialog::backdrop{background:#13202550}
        .row{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.row strong{margin-right:auto;font-size:16px}
        input,select,textarea{border:1px solid #8886;background:transparent;border-radius:9px;padding:7px;min-width:0}
        input{flex:1}textarea{width:100%;resize:vertical;margin:14px 0}
        article{padding:12px 0;border-bottom:1px solid #8884} small{opacity:.75}
        blockquote{padding:6px 12px;margin:8px 0;background:#8881;border-left:4px solid;white-space:pre-wrap;overflow:auto;max-height:150px}
        p,blockquote,small{overflow-wrap:anywhere}p{white-space:pre-wrap;margin:7px 0}
        .list{overflow:auto;flex:1}.toast,.hint{position:fixed;z-index:100005;padding:10px 16px;max-width:320px;pointer-events:none;overflow-wrap:anywhere}
        .toast{bottom:9%;left:50%;transform:translateX(-50%)}.pin{position:fixed;z-index:998;background:#fff0be;color:#493810;padding:0 4px;font-size:12px}
        [hidden]{display:none!important}
      `,
      )
      const panel = node('aside'),
        hint = node('div', '', 'hint'),
        pins = node('div')
      panel.hidden = hint.hidden = true
      shadow.append(css, panel, hint, pins)
      const paint = node(
        'style',
        colors
          .map(
            (c, i) => `
        ::highlight(dshnote${i}fill){background-color:${c}72}
        ::highlight(dshnote${i}line){text-decoration:underline solid ${c} 2px}
      `,
          )
          .join('') + '::highlight(dshnotefocus){background-color:#ff9d0099}',
      )
      function toast(msg) {
        const el = node('div', msg, 'toast')
        shadow.append(el)
        setTimeout(() => el.remove(), 3200)
      }
      function refresh() {
        try {
          notes = read()
        } catch {
          toast('无法读取本地数据，请检查浏览器存储')
          return
        }
        redraw()
        if (!panel.hidden) list()
      }
      function change(fn) {
        try {
          localStorage.setItem(key, JSON.stringify(fn(read())))
        } catch {
          alert('保存失败，请检查本地存储空间或数据格式')
          return false
        }
        refresh()
        return true
      }
      function save(n) {
        return change((all) => [n, ...all.filter((x) => x.id !== n.id)])
      }
      function edit(n, fresh = false) {
        if (!n) return toast('请在同一段回复正文或用户气泡内选中文字')
        const copy = { ...n }
        dialog?.remove()
        dialog = node('dialog')
        const q = node('blockquote', n.quote),
          area = node('textarea'),
          row = node('div', '', 'row'),
          actions = node('div', '', 'row')
        const select = node('select')
        for (const [v, t] of [
          ['fill', '高亮'],
          ['line', '下划线'],
          ['pin', '仅角标'],
        ])
          select.add(new Option(t, v))
        select.value = n.style
        area.value = n.body
        area.rows = 5
        area.placeholder = '写下想法，留空仅标记…'
        function palette() {
          q.style.borderColor = colors[copy.color]
          row.replaceChildren(
            ...colors.map((color, i) => {
              const b = button(i === copy.color ? '✓' : '　', () => {
                copy.color = i
                palette()
              })
              b.title = labels[i]
              b.style.background = color
              b.style.color = '#182027'
              return b
            }),
            select,
          )
        }
        palette()
        function commit() {
          if (save({ ...copy, body: area.value, style: select.value }))
            dialog.close()
        }
        if (!fresh)
          actions.append(
            button(
              '删除',
              () => {
                if (
                  confirm('删除此条批注和标记？') &&
                  change((all) => all.filter((x) => x.id !== n.id))
                )
                  dialog.close()
              },
              'danger',
            ),
            button('仅留标记', () => {
              area.value = ''
              commit()
            }),
          )
        actions.append(
          button('取消', () => dialog.close()),
          button('保存', commit, 'main'),
        )
        dialog.append(
          node('strong', fresh ? '添加批注' : '编辑批注'),
          q,
          row,
          area,
          actions,
        )
        shadow.append(dialog)
        dialog.showModal()
        area.focus()
        area.onkeydown = (e) => {
          if (e.ctrlKey && e.key === 'Enter') commit()
        }
      }
      function drawPins() {
        pins.replaceChildren()
        for (const { n, r } of ranges) {
          if (n.style !== 'pin' && CSS.highlights) continue
          const box = Array.from(r.getClientRects()).at(-1)
          if (!box || box.bottom < 0 || box.top > innerHeight) continue
          const b = button('✎', () => edit(n), 'pin')
          b.title = n.body || n.quote
          b.style.top = Math.max(0, box.top - 10) + 'px'
          b.style.left = Math.min(innerWidth - 24, box.right) + 'px'
          pins.append(b)
        }
      }
      function focus(r) {
        const scroller = r.startContainer.parentElement.closest(
          '[data-conversation-scroll]',
        )
        r.startContainer.parentElement.scrollIntoView({
          block: 'center',
          behavior: 'instant',
        })
        const rect = r.getBoundingClientRect()
        if (scroller)
          scroller.scrollTop +=
            rect.top -
            scroller.getBoundingClientRect().top -
            scroller.clientHeight / 2
        if (CSS.highlights) {
          CSS.highlights.set('dshnotefocus', new Highlight(r))
          clearTimeout(timer)
          timer = setTimeout(() => CSS.highlights.delete('dshnotefocus'), 1400)
        }
      }
      function redraw() {
        const roots = [...document.querySelectorAll(source)].filter(
          (x) => x.getClientRects().length,
        )
        ranges = []
        for (const n of notes)
          if (n.session === session) {
            const r = locate(n, roots)
            if (r) ranges.push({ n, r })
          }
        if (CSS.highlights)
          colors.forEach((_, i) => {
            for (const style of ['fill', 'line']) {
              const rs = ranges
                .filter(({ n }) => n.color === i && n.style === style)
                .map((x) => x.r)
              CSS.highlights.set('dshnote' + i + style, new Highlight(...rs))
            }
          })
        drawPins()
        const target = ranges.find((x) => x.n.id === pending)
        if (target) {
          pending = null
          focus(target.r)
        }
      }
      function jump(n) {
        pending = n.id
        panel.hidden = true
        if (session !== n.session) {
          try {
            ctx.get('uiWorkspace').openSession(n.session)
          } catch {
            pending = null
            return toast('请先打开原会话')
          }
        } else redraw()
        setTimeout(() => {
          if (pending === n.id) {
            pending = null
            toast('未定位到唯一原文，请加载历史消息后重试')
          }
        }, 4000)
      }
      const results = node('div', '', 'list')
      function list() {
        const entries = notes.filter(
          (n) =>
            (scope === '全部' ||
              (scope === '收藏' ? n.star : n.session === session)) &&
            (filter === '' || n.color === Number(filter)) &&
            (n.quote + ' ' + n.body + ' ' + n.title)
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        results.replaceChildren()
        if (!entries.length)
          results.append(node('p', '暂无匹配批注。选中文字后点击「批注」。'))
        for (const n of entries) {
          const card = node('article'),
            q = node('blockquote', n.quote),
            row = node('div', '', 'row')
          q.style.borderColor = colors[n.color]
          q.style.cursor = 'pointer'
          q.onclick = () => jump(n)
          row.append(
            button(n.star ? '★ 已收藏' : '☆ 收藏', () =>
              save({ ...n, star: !n.star }),
            ),
            button('编辑', () => edit(n)),
            button('回到原文', () => jump(n)),
          )
          card.append(
            node('small', n.title + ' · ' + new Date(n.time).toLocaleString()),
            q,
            node('p', n.body),
            row,
          )
          results.append(card)
        }
      }
      function download(json) {
        const content = json
          ? JSON.stringify(notes, null, 2)
          : notes
              .map(
                (n) =>
                  '## ' +
                  n.title +
                  ' · ' +
                  labels[n.color] +
                  '\n\n> ' +
                  n.quote.replaceAll('\n', '\n> ') +
                  '\n\n' +
                  n.body,
              )
              .join('\n\n---\n\n')
        const a = node('a')
        a.href = URL.createObjectURL(
          new Blob([content], { type: 'text/plain;charset=utf-8' }),
        )
        a.download = 'dsh-note.' + (json ? 'json' : 'md')
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      }
      function restore() {
        const file = node('input')
        file.type = 'file'
        file.accept = '.json'
        file.onchange = async () => {
          try {
            const data = JSON.parse(await file.files[0].text())
            if (!Array.isArray(data) || !data.every(valid)) throw Error()
            if (confirm('合并备份？同一 ID 保留本地版本。'))
              change((all) => [
                ...new Map([...data, ...all].map((n) => [n.id, n])).values(),
              ])
          } catch {
            toast('无法导入，请选择有效的 DSH Note JSON 文件')
          }
        }
        file.click()
      }
      function show(tab = '当前') {
        scope = tab
        search = filter = ''
        const header = node('div', '', 'row'),
          tabs = node('div', '', 'row'),
          bar = node('div', '', 'row'),
          foot = node('div', '', 'row')
        header.append(
          node('strong', 'DSH Note  /  批注'),
          button('关闭', () => (panel.hidden = true)),
        )
        for (const t of ['当前', '全部', '收藏'])
          tabs.append(button(t, () => show(t), scope === t ? 'active' : ''))
        const input = node('input'),
          select = node('select')
        input.placeholder = '搜索摘录和笔记'
        input.oninput = () => {
          search = input.value
          list()
        }
        select.add(new Option('所有颜色', ''))
        labels.forEach((l, i) => select.add(new Option(l, i)))
        select.onchange = () => {
          filter = select.value
          list()
        }
        bar.append(input, select)
        foot.append(
          button('备份全部 JSON', () => download(true)),
          button('导入', restore),
          button('导出全部 MD', () => download(false)),
        )
        panel.replaceChildren(header, tabs, bar, results, foot)
        panel.hidden = false
        list()
      }
      function toggle() {
        if (panel.hidden) show(session ? '当前' : '全部')
        else panel.hidden = true
      }
      function hit(e) {
        if (
          !e.target.closest?.(source) ||
          e.target.closest('a,button,input,textarea')
        )
          return
        return ranges.find(
          ({ r }) =>
            r.intersectsNode(e.target) &&
            Array.from(r.getClientRects()).some(
              (b) =>
                e.clientX >= b.left &&
                e.clientX <= b.right &&
                e.clientY >= b.top &&
                e.clientY <= b.bottom,
            ),
        )
      }
      function keys(e) {
        if (dialog?.open || e.isComposing || e.repeat) return
        if (e.key === 'Escape') {
          panel.hidden = true
          return
        }
        if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.code === 'KeyB') toggle()
        else if (['KeyN', 'KeyH'].includes(e.code)) {
          const n = capture(session)
          if (!n) return
          getSelection().removeAllRanges()
          if (e.code === 'KeyN') edit(n, true)
          else save(n)
        } else if (['ArrowUp', 'ArrowDown'].includes(e.code)) {
          const down = e.code === 'ArrowDown'
          const sorted = ranges
            .slice()
            .sort(
              (a, b) =>
                a.r.getBoundingClientRect().top -
                b.r.getBoundingClientRect().top,
            )
          if (!down) sorted.reverse()
          const x =
            sorted.find(
              (x) =>
                (x.r.getBoundingClientRect().top - innerHeight / 2) *
                  (down ? 1 : -1) >
                8,
            ) || sorted[0]
          if (x) focus(x.r)
        } else return
        e.preventDefault()
      }
      function Header({ sessionId }) {
        useEffect(() => {
          session = sessionId
          refresh()
          return () => {
            if (session === sessionId) {
              session = ''
              redraw()
            }
          }
        }, [sessionId])
        return h(
          'button',
          {
            type: 'button',
            title: 'DSH Note · Alt+B',
            onClick: toggle,
            style: btnStyle,
          },
          '✎ 批注',
        )
      }
      const btnStyle = {
        fontSize: '13px',
        whiteSpace: 'nowrap',
        background: 'transparent',
        color: 'inherit',
        border: 0,
        cursor: 'pointer',
        padding: '5px 8px',
      }
      function Actions({ sessionId, readText, clearSelection, dismiss }) {
        return h(
          'span',
          null,
          ...['批注', '高亮'].map((t, i) =>
            h(
              'button',
              {
                type: 'button',
                key: t,
                style: btnStyle,
                onPointerDown: (e) => e.preventDefault(),
                onClick: () => {
                  if (readText() === null) return dismiss()
                  const n = capture(sessionId || session)
                  if (!n) return toast('请在同一正文块内选择文字')
                  session = n.session
                  clearSelection()
                  dismiss()
                  if (i) save(n)
                  else edit(n, true)
                },
              },
              t,
            ),
          ),
        )
      }
      ctx.effect(() => {
        document.head.append(paint)
        document.body.append(mount)
        refresh()
        const events = new AbortController()
        const on = (type, fn) =>
          window.addEventListener(type, fn, {
            signal: events.signal,
            capture: true,
          })
        on('keydown', keys)
        on('storage', (e) => {
          if (e.key === key || !e.key) refresh()
        })
        on('click', (e) => {
          if (!getSelection().isCollapsed) return
          const x = hit(e)
          if (x) {
            hint.hidden = true
            edit(x.n)
          }
        })
        on('pointermove', (e) => {
          const x = hit(e)
          hint.hidden = !x
          if (!x) return
          hint.textContent = (x.n.body || labels[x.n.color]).slice(0, 140)
          hint.style.left =
            Math.max(0, Math.min(innerWidth - 330, e.clientX + 12)) + 'px'
          hint.style.top =
            Math.max(0, Math.min(innerHeight - 125, e.clientY + 16)) + 'px'
        })
        on('scroll', () => {
          hint.hidden = true
          if (pins.childElementCount || ranges.some((x) => x.n.style === 'pin'))
            drawPins()
        })
        on('resize', drawPins)
        const observer = new MutationObserver(() => {
          if (!frame)
            frame = requestAnimationFrame(() => {
              frame = 0
              redraw()
            })
        })
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
        })
        return () => {
          events.abort()
          observer.disconnect()
          cancelAnimationFrame(frame)
          clearTimeout(timer)
          mount.remove()
          paint.remove()
          if (CSS.highlights)
            for (const k of [...CSS.highlights.keys()])
              if (k.startsWith('dshnote')) CSS.highlights.delete(k)
        }
      }, 'dsh-note: annotations')
      for (const [name, component] of [
        ['conversation.session.header.utilities', Header],
        ['conversation.chat.selection-actions', Actions],
      ]) {
        ctx.slots.inject(name, () =>
          ctx.slots.register({ name, id: 'dsh-note', order: 30 }, component),
        )
      }
    }
    return { name: 'dsh-note', inject: ['slots'], apply }
  },
})
