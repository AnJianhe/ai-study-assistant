'use strict'
// 点击匹配到的第一个元素（调试用）：node scripts/click.js "[data-act=\"x\"]"
const { connect, evaluate } = require('./cdp')

async function main() {
  const selector = process.argv[2]
  if (!selector) throw new Error('缺少选择器')
  const { send, ws } = await connect()
  await send('Runtime.enable')
  const expr = '(function(sel){ const el = document.querySelector(sel); if (!el) return false; el.click(); return true; })(' +
    JSON.stringify(selector) + ')'
  const ok = await evaluate(send, expr)
  await new Promise((r) => setTimeout(r, 900))
  ws.close()
  console.log(ok ? '已点击 ' + selector : '没找到 ' + selector)
}

main().catch((err) => {
  console.error('失败:', err.message)
  process.exitCode = 1
})
