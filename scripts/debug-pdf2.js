'use strict'
// 诊断：文件选择器返回什么 + 点击导入后的提示
const { connect, evaluate } = require('./cdp')

async function main() {
  const { send, ws } = await connect()
  await send('Runtime.enable')

  const picked = await evaluate(send, "(async () => { try { const r = await window.api.dialog.pickMaterial(); return JSON.stringify(r).slice(0, 400); } catch (e) { return 'err: ' + (e && e.message); } })()")
  console.log('pickMaterial ->', picked)

  // 点击导入 PDF 并观察 toast
  await evaluate(send, "(() => { const b = document.querySelector('[data-act=\"import-pdf\"]'); if (b) b.click(); return true; })()")
  await new Promise((r) => setTimeout(r, 2500))
  const toasts = await evaluate(send, "Array.from(document.querySelectorAll('.toast')).map(t => t.textContent).join(' | ')")
  console.log('toasts ->', toasts)

  ws.close()
}

main().catch((err) => {
  console.error('失败:', err.message)
  process.exitCode = 1
})
