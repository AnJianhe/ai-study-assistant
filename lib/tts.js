'use strict'
// DeepSeek 语音合成（全家桶 API 的 TTS 独立接口）：
//   POST https://api.deepseek.com/v1/tools/tts
// 整段合成，返回 wav 音频。只走官方域名；自建/中转接口不支持时由前端回退系统语音。

const OFFICIAL = /^https:\/\/api\.deepseek\.com(\/.*)?$/i

// 把用户填的 baseUrl（可能是 https://api.deepseek.com、/v1、/v1/chat/completions）归一化为官方根地址
function normalizeOfficialBase(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!OFFICIAL.test(base)) return ''
  return 'https://api.deepseek.com'
}

function isSupported(baseUrl) {
  return Boolean(normalizeOfficialBase(baseUrl))
}

function cleanForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function synthesize(options) {
  const opts = options || {}
  const base = normalizeOfficialBase(opts.baseUrl)
  if (!base) throw new Error('当前接口地址不支持语音合成（需要 DeepSeek 官方接口）')
  const apiKey = String(opts.apiKey || '').trim()
  if (!apiKey) throw new Error('还没有配置 API Key，无法朗读')

  let text = cleanForSpeech(opts.text)
  if (!text) throw new Error('没有可朗读的文字')
  // 接口按"计费字符"限 10000，汉字算 2 个；这里按 4000 个汉字以内截断，避免超限报 400
  if (text.length > 4000) text = text.slice(0, 4000)

  const voiceId = opts.voiceId === 'tide' ? 'tide' : 'stella'
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), Math.max(15000, Number(opts.timeoutMs) || 60000))
  try {
    const res = await fetch(base + '/v1/tools/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey
      },
      body: JSON.stringify({ text: text, voice_id: voiceId, format: 'wav', filter_markdown: true }),
      signal: controller.signal
    })
    if (!res.ok) {
      let detail = ''
      try {
        detail = (await res.text()).slice(0, 200)
      } catch (_err) {
        /* 忽略读取失败 */
      }
      if (res.status === 400) throw new Error('这段文字不能朗读（可能是内容审核未通过）')
      if (res.status === 429) throw new Error('朗读请求太多，请稍后再试')
      if (res.status === 503) throw new Error('语音服务繁忙，请稍后再试')
      throw new Error('语音合成失败（HTTP ' + res.status + '）' + (detail ? '：' + detail : ''))
    }
    const buffer = Buffer.from(await res.arrayBuffer())
    if (!buffer.length) throw new Error('语音合成没有返回音频')
    return { mime: 'audio/wav', base64: buffer.toString('base64'), bytes: buffer.length }
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('语音合成超时，请稍后再试')
    throw err
  } finally {
    clearTimeout(timeout)
  }
}

module.exports = { synthesize, isSupported, normalizeOfficialBase, cleanForSpeech }
