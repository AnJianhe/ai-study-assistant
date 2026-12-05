'use strict'
// 用真实 Key 验证 TTS：合成 → Blob 播放 → 是否真的出声（检查 playing 事件）
const { connect, evaluate } = require('./cdp')

async function main() {
  const { send, ws } = await connect()
  await send('Runtime.enable')

  const result = await evaluate(send, `(async () => {
    try {
      const res = await window.api.tts.speak({ text: '你好，我是你的学习助手，现在开始给你讲这道题。' });
      if (!res || !res.base64) return { error: '没有返回音频' };
      const bytes = Uint8Array.from(atob(res.base64), function (c) { return c.charCodeAt(0); });
      const blob = new Blob([bytes], { type: res.mime || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      const outcome = await new Promise(function (resolve) {
        let settled = false;
        const finish = function (value) {
          if (settled) return;
          settled = true;
          try { audio.pause(); URL.revokeObjectURL(url); } catch (e) {}
          resolve(value);
        };
        audio.onplaying = function () {
          finish({ played: true, duration: audio.duration, bytes: bytes.length });
        };
        audio.onerror = function () {
          finish({ played: false, error: '媒体解码失败', code: audio.error && audio.error.code });
        };
        audio.play().catch(function (e) { finish({ played: false, error: 'play 被拒绝：' + e.message }); });
        setTimeout(function () {
          finish({ played: false, error: '超时未开始播放', readyState: audio.readyState, duration: audio.duration });
        }, 8000);
      });
      return outcome;
    } catch (err) {
      return { error: String(err && err.message ? err.message : err) };
    }
  })()`)

  console.log('TTS 播放结果:', JSON.stringify(result))
  const ok = result && result.played === true && Number(result.duration) > 0
  console.log(ok ? 'PASS 音频真的开始播放了' : 'FAIL 音频没有正常播放')
  if (!ok) process.exitCode = 1
  ws.close()
}

main().catch((err) => {
  console.error('验证失败:', err.message)
  process.exitCode = 1
})
