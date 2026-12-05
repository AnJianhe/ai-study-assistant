'use strict'
// 验证 1.5.0 新功能：黑板、试卷打印、专注模式、TTS 按钮、PDF 导入入口
const { connect, evaluate } = require('./cdp')

function check(name, ok, detail) {
  if (ok) console.log('  PASS ' + name)
  else {
    console.log('  FAIL ' + name + (detail === undefined ? '' : ' ' + JSON.stringify(detail)))
    process.exitCode = 1
  }
}

async function waitFor(send, expr, timeoutMs) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const v = await evaluate(send, expr)
    if (v) return v
    await new Promise((r) => setTimeout(r, 400))
  }
  return null
}

async function goto(send, route) {
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="nav"][data-route="${route}"]'); if (b) b.click(); return true; })()`)
  await new Promise((r) => setTimeout(r, 600))
}

async function main() {
  const { send, ws } = await connect()
  await send('Runtime.enable')

  // 1. 黑板页面
  await goto(send, 'board')
  check('黑板页已打开', Boolean(await waitFor(send, `!!document.querySelector('.board-surface')`, 6000)), '')
  const drawn = await (async () => {
    await evaluate(send, `(() => {
      const ta = document.querySelector('#board-prompt');
      if (!ta) return false;
      ta.value = '画一个 y = 2x + 1 的图像';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      const btn = document.querySelector('[data-act="board-draw"]');
      if (btn) btn.click();
      return true;
    })()`)
    return waitFor(send, `!!document.querySelector('.board-surface svg')`, 30000)
  })()
  check('黑板画出 SVG', Boolean(drawn), drawn)
  const svgInfo = await evaluate(send, `(() => {
    const svg = document.querySelector('.board-surface svg');
    return svg ? { tags: svg.innerHTML.length, hasScript: /<script/i.test(svg.outerHTML) } : null;
  })()`)
  check('SVG 已渲染且无脚本', Boolean(svgInfo && svgInfo.tags > 50 && !svgInfo.hasScript), svgInfo)

  // 2. 试卷打印
  await goto(send, 'paper')
  check('试卷页已打开', Boolean(await waitFor(send, `!!document.querySelector('.paper-form')`, 6000)), '')
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="paper-generate"]'); if (b) b.click(); return true; })()`)
  const paper = await waitFor(send, `(() => {
    const sheet = document.querySelector('.paper-sheet');
    if (!sheet) return '';
    const qs = sheet.querySelectorAll('.paper-q').length;
    return qs > 0 ? { qs: qs, title: (sheet.querySelector('.paper-title') || {}).textContent || '' } : '';
  })()`, 30000)
  check('试卷生成并预览', Boolean(paper && paper.qs >= 3), paper)
  const printBtn = await evaluate(send, `!!document.querySelector('[data-act="paper-print"]')`)
  check('打印按钮存在', Boolean(printBtn), printBtn)

  // 3. 专注模式
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="focus-start"]'); if (b) b.click(); return true; })()`)
  const focus = await waitFor(send, `(() => {
    const root = document.getElementById('focus-root');
    if (!root || root.hidden) return '';
    const t = document.getElementById('focus-timer');
    return t ? t.textContent : '';
  })()`, 6000)
  check('专注覆盖层出现', Boolean(focus && /^\d{2}:\d{2}$/.test(focus)), focus)
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="focus-end"]'); if (b) b.click(); return true; })()`)
  await new Promise((r) => setTimeout(r, 500))
  const focusHidden = await evaluate(send, `(document.getElementById('focus-root') || {}).hidden`)
  check('专注可结束', focusHidden === true, focusHidden)

  // 4. AI 助手：朗读按钮 + 发送消息
  await goto(send, 'assistant')
  await waitFor(send, `!!document.querySelector('#chat-input')`, 6000)
  await evaluate(send, `(() => {
    const input = document.querySelector('#chat-input');
    input.value = '你好';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = document.querySelector('[data-act="chat-send"]');
    if (btn) btn.click();
    return true;
  })()`)
  const speakBtn = await waitFor(send, `!!document.querySelector('[data-act="speak-msg"]')`, 30000)
  check('回答有朗读按钮', Boolean(speakBtn), speakBtn)
  const clicked = await evaluate(send, `(() => { const b = document.querySelector('[data-act="speak-msg"]'); if (b) b.click(); return true; })()`)
  check('点击朗读不报错', clicked === true, clicked)

  // 5. 资料库入口
  await goto(send, 'library')
  await evaluate(send, `(() => {
    const tab = document.querySelector('[data-act="lib-tab"][data-tab="materials"]');
    if (tab) tab.click();
    return true;
  })()`)
  await new Promise((r) => setTimeout(r, 500))
  const lib = await evaluate(send, `({
    homework: !!document.querySelector('[data-act="upload-homework"]'),
    pdf: !!document.querySelector('[data-act="import-pdf"]')
  })`)
  check('资料库有「上传今天的作业」', Boolean(lib.homework), lib)
  check('资料库有「导入 PDF」', Boolean(lib.pdf), lib)

  const errors = await evaluate(send, `window.__dshTestErrors || []`)
  ws.close()
  console.log('\n结果：' + (process.exitCode ? '有失败项' : '全部通过'))
}

main().catch((err) => {
  console.error('验证失败:', err.message)
  process.exitCode = 1
})
