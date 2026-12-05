'use strict'
// 打开指定页面（调试用）：node scripts/goto.js board
const { connect, evaluate } = require('./cdp')

async function main() {
  const route = process.argv[2] || 'home'
  const { send, ws } = await connect()
  await send('Runtime.enable')
  await evaluate(send, "(() => { location.hash = '#/" + route + "'; return true; })()")
  await new Promise((r) => setTimeout(r, 1200))
  ws.close()
  console.log('已打开 #/' + route)
}

main().catch((err) => {
  console.error('失败:', err.message)
  process.exitCode = 1
})
