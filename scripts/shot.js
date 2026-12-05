'use strict'
// 通过 CDP 截屏保存到文件（调试用）：node scripts/shot.js 输出路径
const fs = require('fs')
const { connect, sendRaw } = require('./cdp')

async function main() {
  const out = process.argv[2] || 'shot.png'
  const { send, ws } = await connect()
  await send('Page.enable').catch(() => {})
  const res = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(out, Buffer.from(res.data, 'base64'))
  ws.close()
  console.log('已保存', out)
}

main().catch((err) => {
  console.error('截图失败:', err.message)
  process.exitCode = 1
})
