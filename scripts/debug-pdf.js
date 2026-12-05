'use strict'
// 诊断 pdf.js 在页面里能否加载与解析
const { connect, evaluate } = require('./cdp')

async function main() {
  const { send, ws } = await connect()
  await send('Runtime.enable')

  const loaded = await evaluate(send, "(async () => { try { const m = await import('./assets/vendor/pdfjs/pdf.mjs'); return 'loaded:' + typeof m.getDocument; } catch (e) { return 'import-error: ' + (e && e.message); } })()")
  console.log('import ->', loaded)

  const doc = await evaluate(send, "(async () => { try { const mod = await import('./assets/vendor/pdfjs/pdf.mjs'); const lib = mod.default || mod; const d = await lib.getDocument({ data: new Uint8Array([37,80,68,70,45,49,46,52]) }).promise; return 'pages:' + d.numPages; } catch (e) { return 'doc-error: ' + (e && e.message); } })()")
  console.log('getDocument ->', doc)

  const matCount = await evaluate(send, "(async () => (await window.api.materials.list()).length)()")
  console.log('materials ->', matCount)

  ws.close()
}

main().catch((err) => {
  console.error('失败:', err.message)
  process.exitCode = 1
})
