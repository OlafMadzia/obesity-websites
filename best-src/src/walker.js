// The little person on top of the planet, and the dog who joins them.
import * as THREE from 'three'
import { scene, nodes, paint, tinted, dust } from './world.js'
import { R, TAU, clamp, lerp, damp, smooth, rand, ground, calm, Spring } from './util.js'
import { sound } from './sound.js'

export const SHAPES = [[1, 1, 1], [1.2, 0.9, 1.2], [0.86, 1.16, 0.86], [1.06, 1.14, 1.06], [0.88, 0.8, 0.88]]
export const SKINS = ['#ff7a66', '#ffc93c', '#5b8df6', '#57c08a', '#ff9fc0', '#8b5a3c', '#f2c9a0', '#7b6ad6']

export class Walker {
  constructor (skin = SKINS[0], shape = 0) {
    this.root = new THREE.Group(); this.hip = new THREE.Group(); this.root.add(this.hip)
    this.mat = tinted(skin)
    const take = n => { const o = nodes[n].clone(true); return o }
    this.body = take('wBody'); this.legL = take('wLegL'); this.legR = take('wLegR')
    this.hip.add(this.body, this.legL, this.legR)
    this.body.traverse(o => { this[o.name] = o; if (o.isMesh) { o.castShadow = true; o.material = ['wBody', 'wArmL', 'wArmR'].includes(o.name) ? this.mat : paint } })
    for (const l of [this.legL, this.legR]) l.material = paint
    this.phase = 0; this.speed = 0; this.turn = 0; this.blink = rand(2, 5); this.sleep = 0; this.jump = 0; this.jv = 0; this.wave = 0; this.size = 1
    this.sq = new Spring(0, 260, 13); this.s = SHAPES[shape].slice(); this.sto = SHAPES[shape]; this.look = new THREE.Vector2(); this.seed = rand(9); this.arms = 0
    this.base = this.body.position.clone(); this.eye = this.wEyeL.scale.y
  }

  set skin (c) { this.mat.color.set(c) }
  set shape (i) { this.sto = SHAPES[i]; this.sq.s += 5 }
  hop (v = 5.2) { if (this.jump <= 0.01) { this.jv = v; this.sq.s -= 4 } }
  cheer () { this.hop(6.2); this.wave = 1.6 }

  /** speed: ground speed under the feet, signed */
  update (dt, t, speed = 0) {
    const g = this.hip; const walking = clamp(Math.abs(speed) / 2.2)
    this.speed = damp(this.speed, walking, 9, dt)
    const prev = this.phase; this.phase += Math.abs(speed) * dt * 2.1
    if (this.main && Math.floor(prev / Math.PI) !== Math.floor(this.phase / Math.PI) && walking > 0.2) sound.step()
    const sw = Math.sin(this.phase) * this.speed; const idle = calm ? 0 : Math.sin(t * 2.1 + this.seed)
    this.legL.rotation.x = -sw * 0.95; this.legR.rotation.x = sw * 0.95
    this.legL.position.y = 0.38 + Math.max(0, Math.cos(this.phase)) * 0.12 * this.speed; this.legR.position.y = 0.38 + Math.max(0, -Math.cos(this.phase)) * 0.12 * this.speed
    this.wave = Math.max(0, this.wave - dt); const wv = smooth(this.wave * 3)
    const up = Math.max(this.arms, 0)
    this.wArmL.rotation.set(sw * 0.8, 0, lerp(0.05 + idle * 0.04, -2.3, up)); this.wArmR.rotation.set(-sw * 0.8, 0, lerp(-0.05 - idle * 0.04, 2.3 + Math.sin(t * 14) * 0.35 * wv, Math.max(wv, up)))
    this.body.position.set(this.base.x, this.base.y + Math.abs(Math.cos(this.phase)) * 0.09 * this.speed, this.base.z)
    this.body.rotation.set(this.speed * 0.12, 0, Math.sin(this.phase) * 0.07 * this.speed)
    this.wSprout.rotation.z = Math.sin(this.phase * 2) * 0.3 * this.speed + idle * 0.09 - this.sq.v * 0.5; this.wSprout.rotation.x = -this.speed * 0.35
    if (this.jv || this.jump > 0) { this.jump += this.jv * dt; this.jv -= 17 * dt; if (this.jump <= 0) { this.jump = 0; if (this.jv < -2) { this.sq.s -= 5; if (this.main) { sound.thud() } } this.jv = 0 } }
    const q = this.sq.step(dt) + idle * 0.012
    for (let i = 0; i < 3; i++) this.s[i] = damp(this.s[i], this.sto[i], 9, dt)
    g.scale.set(this.s[0] * (1 - q * 0.5) * this.size, this.s[1] * (1 + q) * this.size, this.s[2] * (1 - q * 0.5) * this.size); g.position.y = this.jump
    this.blink -= dt; if (this.blink < -0.13) this.blink = rand(1.8, 5)
    const lid = Math.max(this.blink < 0 ? 0.12 : 1, 0.12); const e = lerp(lid, 0.12, this.sleep)
    this.wEyeL.scale.y = this.wEyeR.scale.y = damp(this.wEyeL.scale.y, this.eye * e, 30, dt); this.wShine.visible = e > 0.5
    const lx = clamp(this.look.x, -1, 1) * 0.045; const ly = clamp(this.look.y, -1, 1) * 0.035
    if (!this.ex) { this.ex = [this.wEyeL.position.clone(), this.wEyeR.position.clone(), this.wShine.position.clone()] }
    this.wEyeL.position.set(this.ex[0].x + lx, this.ex[0].y + ly, this.ex[0].z); this.wEyeR.position.set(this.ex[1].x + lx, this.ex[1].y + ly, this.ex[1].z); this.wShine.position.set(this.ex[2].x + lx, this.ex[2].y + ly, this.ex[2].z)
  }
}

export class Dog {
  constructor () {
    this.root = new THREE.Group(); this.o = nodes.dog.clone(true); this.root.add(this.o); this.o.traverse(m => { this[m.name] = m; if (m.isMesh) { m.material = paint; m.castShadow = true } })
    this.ph = 0; this.sp = 0; this.jump = 0; this.jv = 0; this.sit = 0; this.o.scale.setScalar(0.92)
  }

  hop () { if (this.jump <= 0) { this.jv = 4.5; sound.boing() } }
  update (dt, t, speed, sit) {
    this.sp = damp(this.sp, clamp(Math.abs(speed) / 2), 8, dt); this.ph += Math.abs(speed) * dt * 3.4; this.sit = damp(this.sit, sit ? 1 : 0, 6, dt)
    const s = Math.sin(this.ph) * this.sp * 0.8
    this.dogL0.rotation.z = s; this.dogL3.rotation.z = s; this.dogL1.rotation.z = -s; this.dogL2.rotation.z = -s
    this.dogL2.rotation.z += this.sit * 1.1; this.dogL3.rotation.z += this.sit * 1.1
    this.o.rotation.z = this.sit * 0.42; this.dogHead.rotation.z = -this.sit * 0.36 + Math.sin(t * 1.7) * 0.06; this.dogHead.rotation.x = Math.sin(t * 0.9) * 0.14
    this.dogTail.rotation.x = calm ? 0 : Math.sin(t * 13) * 0.55
    if (this.jv || this.jump > 0) { this.jump += this.jv * dt; this.jv -= 16 * dt; if (this.jump <= 0) this.jump = this.jv = 0 }
    this.o.position.y = this.jump + Math.abs(Math.sin(this.ph)) * 0.08 * this.sp - this.sit * 0.02
  }
}
export { ground, R, TAU, scene, dust }
