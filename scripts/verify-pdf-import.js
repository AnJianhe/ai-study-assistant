'use strict'
// 验证：导入 PDF → 逐页转 PNG → 存成材料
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
    await new Promise((r) => setTimeout(r, 500))
  }
  return null
}

async function main() {
  const { send, ws } = await connect()
  await send('Runtime.enable')
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="nav"][data-route="library"]'); if (b) b.click(); return true; })()`)
  await new Promise((r) => setTimeout(r, 700))
  await evaluate(send, `(() => { const t = document.querySelector('[data-act="lib-tab"][data-tab="materials"]'); if (t) t.click(); return true; })()`)
  await new Promise((r) => setTimeout(r, 600))

  const before = await evaluate(send, `(async () => (await window.api.materials.list()).length)()`)
  await evaluate(send, `(() => { const b = document.querySelector('[data-act="import-pdf"]'); if (b) b.click(); return true; })()`)

  const done = await waitFor(send, `(async () => {
    const list = await window.api.materials.list();
    const pdf = list.filter((m) => /第\\s*\\d+\\s*页/.test(m.name || ''));
    return pdf.length ? pdf : '';
  })()`, 120000)
  check('PDF 已转成图片材料', Array.isArray(done) && done.length >= 1, done && done.length)
  if (Array.isArray(done) && done.length) {
    check('材料名称带页码', /第\s*1\s*页/.test(done[0].name || ''), done[0].name)
    check('材料类型是试卷图片', done[0].kind === 'paper', done[0].kind)
    check('材料有图片内容', done[0].hasFile === true || Number(done[0].size) > 0, done[0])
  }
  const after = await evaluate(send, `(async () => (await window.api.materials.list()).length)()`)
  check('材料数量增加', Number(after) > Number(before), { before, after })

  ws.close()
  console.log('\n结果：' + (process.exitCode ? '有失败项' : '全部通过'))
}

main().catch((err) => {
  console.error('验证失败:', err.message)
  process.exitCode = 1
})
