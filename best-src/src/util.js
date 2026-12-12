export const R = 14, N = 8, TAU = Math.PI * 2
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a)
export const pick = a => a[Math.floor(Math.random() * a.length)]
export const $ = (s, el = document) => el.querySelector(s)
export const $$ = (s, el = document) => [...el.querySelectorAll(s)]
export const ground = (x, z) => Math.sqrt(R * R - x * x - z * z)
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]calm/.test(location.search)

// a spring that overshoots a little, for anything that should feel like a toy
export class Spring {
  constructor (v = 0, k = 170, c = 14) { this.v = this.to = v; this.s = 0; this.k = k; this.c = c }
  step (dt) {
    if (calm) { this.v = this.to; return this.v }
    const n = Math.ceil(dt / 0.008); const h = dt / n
    for (let i = 0; i < n; i++) { this.s += (-(this.v - this.to) * this.k - this.s * this.c) * h; this.v += this.s * h }
    return this.v
  }
}
