// Every sound is made in the browser. Off until the visitor turns it on.
import { rand, pick } from './util.js'
let ctx, out, wet, on = false, beat
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const hz = n => 261.63 * 2 ** (n / 12)
let root = 0

function start () {
  ctx = new (window.AudioContext || window.webkitAudioContext)()
  out = ctx.createGain(); out.gain.value = 0.5
  const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination)
  wet = ctx.createDelay(1); wet.delayTime.value = 0.29
  const fb = ctx.createGain(); fb.gain.value = 0.32; const lp = ctx.createBiquadFilter(); lp.frequency.value = 1800
  wet.connect(lp); lp.connect(fb); fb.connect(wet); lp.connect(out)
}
function tone (f, { d = 0.4, g = 0.2, type = 'sine', to, at = 0, echo = 0 } = {}) {
  if (!on) return
  const t = ctx.currentTime + at; const o = ctx.createOscillator(); const a = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d)
  a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(a); a.connect(out); if (echo) { const e = ctx.createGain(); e.gain.value = echo; a.connect(e); e.connect(wet) }
  o.start(t); o.stop(t + d + 0.05)
}
function hiss (d, g, f, q = 1, at = 0) {
  if (!on) return
  const n = Math.floor(ctx.sampleRate * d); const b = ctx.createBuffer(1, n, ctx.sampleRate); const x = b.getChannelData(0)
  for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
  const s = ctx.createBufferSource(); s.buffer = b; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q
  const a = ctx.createGain(); a.gain.value = g; s.connect(bp); bp.connect(a); a.connect(out); s.start(ctx.currentTime + at)
}
// wooden marimba: a soft sine with a short overtone
const wood = (n, g = 0.16, at = 0) => { tone(hz(n), { d: 0.7, g, at, echo: 0.35 }); tone(hz(n) * 3.93, { d: 0.09, g: g * 0.35, at }) }

export const sound = {
  get on () { return on },
  toggle () {
    if (!ctx) start()
    on = !on; ctx.resume()
    if (on) { wood(0); wood(4, 0.16, 0.09); wood(7, 0.16, 0.18); let i = 0; beat = setInterval(() => { if (document.hidden) return; i++; if (i % 8 === 0) wood(root - 12, 0.1); if (Math.random() < 0.42) wood(root + pick(scale.slice(0, 7)), rand(0.025, 0.07)) }, 270) } else clearInterval(beat)
    return on
  },
  mood (r) { root = r },
  note: i => wood(scale[i % scale.length] + 12 * Math.floor(i / scale.length), 0.26),
  pop: (p = 1) => tone(340 * p, { d: 0.13, g: 0.25, to: 900 * p }),
  tick: () => tone(1500, { d: 0.03, g: 0.06, type: 'triangle' }),
  step: () => { hiss(0.06, 0.16, 420, 1.2) },
  thud: () => { tone(150, { d: 0.22, g: 0.4, to: 55 }); hiss(0.12, 0.2, 300) },
  clink: () => tone(rand(1500, 2300), { d: 0.12, g: 0.05, type: 'triangle' }),
  boing: () => tone(180, { d: 0.34, g: 0.22, to: 420, type: 'triangle' }),
  ring: () => { tone(1960, { d: 0.09, g: 0.05, type: 'square' }); tone(2350, { d: 0.09, g: 0.04, type: 'square', at: 0.05 }) },
  pour: () => { for (let i = 0; i < 9; i++) tone(rand(380, 520) + i * 45, { d: 0.09, g: 0.07, at: i * 0.07, to: 700 + i * 60 }) },
  crackle: g => hiss(0.16, 0.12 * g, rand(700, 2600), 4),
  air: up => hiss(1.6, 0.14, up ? 900 : 500, 0.7),
  win: () => [0, 4, 7, 12, 16].forEach((n, i) => wood(n, 0.22, i * 0.085)),
  no: () => { wood(3, 0.16); wood(0, 0.16, 0.12) }
}
