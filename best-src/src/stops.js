// The eight places on the planet. Each one is a small toy with its own rules.
import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { scene, planet, nodes, paint, solid, tinted, COL, burst, dust, RoundedBoxGeometry, light, phone } from './world.js'
import { Walker, SKINS } from './walker.js'
import { R, TAU, clamp, lerp, damp, smooth, rand, pick, $, $$, calm, Spring } from './util.js'
import { sound } from './sound.js'

const V = new THREE.Vector3(); const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const S3 = new THREE.Vector3(); const E = new THREE.Euler()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const say = (el, html) => { if (el.innerHTML !== html) { el.innerHTML = html; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') } }
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = shadow; return o }
const worldOf = (o, x = 0, y = 0, z = 0) => o.localToWorld(new THREE.Vector3(x, y, z))

/** base class: `near` is 1 when the stop is at the top of the planet and 0 once it is a whole stop away */
class Stop {
  constructor (i, app) { this.i = i; this.app = app; this.g = nodes['S' + i]; this.el = $(`[data-stop="${i}"]`); this.near = 0; this.grab = [] }
  update () {} idle () {} down () { return false } drag () {} up () {} arrive () {} leave () {} rest () {}
}

// ---------- 1. sleep ----------
class Sleep extends Stop {
  constructor (app) {
    super(0, app); this.in = $('#hours'); this.out = $('#hoursOut'); this.msg = $('#sleepMsg'); this.hunger = 0; this.door = new Spring(0, 90, 9)
    this.lamp = new THREE.PointLight('#fff3c4', 0, 6, 1.6); this.lamp.position.set(0, 1.2, 0.9); nodes.fridge.add(this.lamp)
    this.bl = nodes.bellL.rotation.z; this.br = nodes.bellR.rotation.z; this.home = nodes.fridge.position.clone(); this.clock = nodes.clock.position.clone(); this.fq = nodes.fridge.quaternion.clone()
    this.snacks = ['fDonut', 'fPizza', 'fBurger', 'fIce'].map((n, k) => { const o = mesh(nodes[n].geometry, paint); this.g.add(o); o.userData.s = new Spring(0, 140, 11); o.userData.k = k; return o })
    const z = new THREE.Shape(); [[-0.4, 0.5], [0.4, 0.5], [0.4, 0.31], [-0.13, -0.31], [0.4, -0.31], [0.4, -0.5], [-0.4, -0.5], [-0.4, -0.31], [0.13, 0.31], [-0.4, 0.31]].forEach((p, k) => z[k ? 'lineTo' : 'moveTo'](...p))
    const zg = new THREE.ExtrudeGeometry(z, { depth: 0.1, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2 }); this.zs = Array.from({ length: 4 }, (_, k) => { const o = mesh(zg, solid(COL.navy)); o.userData.o = k / 4; this.g.add(o); return o })
    const set = () => this.set(parseFloat(this.in.value)); this.in.addEventListener('input', () => { set(); sound.tick() }); this.h = 6; set()
  }

  set (h) {
    const was = this.h; this.h = h; this.hunger = clamp((7.3 - h) / 3.2)
    this.in.style.setProperty('--f', `${(h - 4) / 6 * 100}%`)
    this.out.textContent = `${h % 1 ? Math.floor(h) + '½' : h} hours`
    say(this.msg, h < 7 ? (h <= 5 ? 'Far less than most adults need. Hunger goes up.' : 'Below the recommended range.') : h <= 9 ? 'Within the recommended range.' : 'More than most adults need, though some nights call for it.')
    if (was < 7 && h >= 7) sound.pop(0.8)
    if (was >= 7 && h < 7) { sound.boing(); this.app.walker.hop(3) }
  }

  down (hit) { if (hit.on(nodes.clock)) { this.kick = 1; sound.ring(); return true } if (hit.on(nodes.fridge)) { this.door.s += 9; sound.thud(); return true } return false }
  update (dt, t) {
    const h = this.hunger; const sh = calm ? 0 : h * h * this.near; this.kick = Math.max(0, (this.kick || 0) - dt * 1.4)
    this.door.to = h > 0.06 ? 0.35 + h * 1.5 + Math.sin(t * 7) * 0.14 * h : 0
    nodes.fridgeDoor.rotation.y = -Math.max(0, this.door.step(dt)); this.lamp.intensity = clamp(this.door.v) * (4 + light.night * 10)
    nodes.fridge.position.y = this.home.y + Math.abs(Math.sin(t * 9)) * 0.16 * sh; nodes.fridge.quaternion.copy(this.fq).multiply(Q.setFromEuler(E.set(0, 0, Math.sin(t * 18) * 0.035 * sh)))
    const r = Math.max(h * 0.7, this.kick); const rat = calm ? 0 : Math.sin(t * 46) * 0.05 * r * this.near
    nodes.clock.position.y = this.clock.y + Math.abs(rat); nodes.bellL.rotation.z = this.bl + rat * 4; nodes.bellR.rotation.z = this.br + rat * 4
    const wake = 23 + this.h; this.ch = damp(this.ch ?? wake, wake, 7, dt); nodes.handH.rotation.z = -this.ch / 12 * TAU; nodes.handM.rotation.z = -(this.ch % 1) * TAU
    for (const o of this.snacks) {
      const u = o.userData; u.s.to = h > 0.15 + u.k * 0.2 ? 0.95 : 0; const s = Math.max(0.001, u.s.step(dt)); o.visible = s > 0.01; o.scale.setScalar(s)
      const a = t * (calm ? 0 : 0.8) + u.k * TAU / 4; o.position.set(1.5 + Math.cos(a) * 1.25, 2.75 + Math.sin(a * 2) * 0.16, -0.4 + Math.sin(a) * 0.7); o.rotation.y = Math.sin(a) * 0.5
    }
    for (const o of this.zs) { const u = o.userData; u.o = (u.o + dt * 0.28) % 1; const s = (1 - h) * Math.sin(u.o * Math.PI) * 0.42 * this.near; o.visible = s > 0.02 && !calm; o.scale.setScalar(Math.max(0.001, s)); o.position.set(1.75 + u.o * 0.9 + Math.sin(u.o * 7) * 0.12, 1.7 + u.o * 1.7, 0) }
    this.app.walker.sleep = this.near > 0.75 ? 1 - smooth((h - 0.35) * 2.4) : 0
  }
}

// ---------- 2. street ----------
class Street extends Stop {
  constructor (app) {
    super(1, app); this.msg = $('#streetMsg'); this.items = {}
    for (const b of $$('[data-build]')) {
      const o = nodes[b.dataset.build]; this.items[b.dataset.build] = { o, y: o.position.y, x: o.position.x, on: false, d: 0, v: 0, sq: new Spring(0, 220, 11), b }; o.visible = false
      b.addEventListener('click', () => this.toggle(b.dataset.build))
    }
    this.bq = nodes.standBurger.quaternion.clone()
  }

  toggle (k) {
    const it = this.items[k]; it.on = !it.on; it.b.setAttribute('aria-pressed', it.on)
    if (it.on) { it.o.visible = true; it.d = calm ? 0 : 1; it.v = 0; it.landed = false; sound.pop(1.2) } else { sound.pop(0.7); burst(worldOf(it.o, 0, 1, 0), 12, ['#fff3da', COL.white]); it.gone = 1 }
    const n = Object.values(this.items).filter(i => i.on).length
    say(this.msg, [`<b>1</b> easy choice on this street.`, `<b>2</b> easy choices on this street.`, `<b>3</b> easy choices on this street.`, `<b>4</b> easy choices on this street.`, `<b>5</b> easy choices, and nobody needed more willpower.`][n])
    if (n === 4) setTimeout(() => { this.app.walker.cheer(); sound.win(); burst(V.set(0.5, R + 3.5, 0).clone(), 50) }, 900)
  }

  update (dt, t) {
    for (const k in this.items) {
      const it = this.items[k]; if (!it.o.visible) continue
      if (it.on) {
        it.gone = 0
        if (!it.landed) {
          if (k === 'bBus') { it.d = damp(it.d, 0, 2.6, dt); it.o.position.x = it.x - it.d * 9; if (it.d < 0.01) { it.landed = true; it.sq.s = 3; sound.boing() } } else { it.v += 26 * dt; it.d -= it.v * dt / 10; if (it.d <= 0) { it.d = 0; it.landed = true; it.sq.s = -7; sound.thud(); dust(worldOf(it.o, 0, 0.2, 0), 18); this.app.shake(0.12) } }
        }
      } else { it.gone -= dt * 5; if (it.gone <= 0) { it.o.visible = false } }
      const q = it.sq.step(dt); const g = it.on ? 1 : Math.max(0.001, it.gone)
      if (k !== 'bBus') it.o.position.y = it.y + it.d * 10
      it.o.scale.set((1 - q * 0.5) * g, (1 + q) * g, (1 - q * 0.5) * g)
    }
    nodes.standBurger.quaternion.copy(this.bq).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), calm ? 0 : t * 0.7))
  }
}

// ---------- 3. lunch ----------
const CUBES = 56; const CS = 0.27
class Lunch extends Stop {
  constructor (app) {
    super(2, app); this.msg = $('#sugarMsg'); this.num = $('#sugarNum'); this.bar = $('#sugarBar'); this.total = 0; this.queue = 0; this.wait = 0
    const prof = [[0.001, 0], [0.4, 0], [0.43, 0.04], [0.56, 1.55], [0.52, 1.56], [0.39, 0.1], [0.001, 0.09]].map(p => new THREE.Vector2(...p))
    const glass = mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshPhysicalMaterial({ color: '#eaf7ff', transparent: true, opacity: 0.32, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.5 })); glass.position.set(2.05, 1.08, -0.5); glass.castShadow = false; glass.renderOrder = 3; this.glass = glass
    this.liq = mesh(new THREE.CylinderGeometry(0.52, 0.39, 1.3, 40, 1).translate(0, 0.65, 0), solid('#69c8ec', { roughness: 0.25 })); this.liq.position.set(2.05, 1.18, -0.5)
    this.straw = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.16, 1.5, 0], [0.22, 1.9, 0], [0.5, 2.15, 0]].map(p => new THREE.Vector3(...p))), 24, 0.045, 10), solid(COL.coral)); this.straw.position.set(1.95, 1.25, -0.5)
    this.g.add(this.liq, this.straw, glass); this.lv = new Spring(0.75, 60, 6); this.col = new THREE.Color('#69c8ec')
    this.mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(CS, CS, CS, 2, 0.045), solid('#fffdf8', { roughness: 0.9 }), CUBES); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.g.add(this.mesh)
    const w = this.w = new CANNON.World({ gravity: new CANNON.Vec3(0, -14, 0), allowSleep: true }); w.defaultContactMaterial.friction = 0.35; w.defaultContactMaterial.restitution = 0.18; w.solver.iterations = 8
    const fixed = (s, x, y, z) => { const b = new CANNON.Body({ mass: 0, shape: s }); b.position.set(x, y, z); w.addBody(b) }
    fixed(new CANNON.Box(new CANNON.Vec3(2.2, 0.3, 1.05)), 0.7, 0.78, -0.55); fixed(new CANNON.Sphere(R), 0, -R, 0); fixed(new CANNON.Cylinder(0.56, 0.42, 1.6, 12), 2.05, 1.9, -0.5); fixed(new CANNON.Box(new CANNON.Vec3(0.55, 0.2, 0.5)), -0.95, 1.28, -0.3)
    this.bodies = []; for (let k = 0; k < CUBES; k++) this.mesh.setMatrixAt(k, ZERO)
    for (const b of $$('[data-drink]')) b.addEventListener('click', () => this.pour(b))
    $('#clearTable').addEventListener('click', () => this.clear())
  }

  pour (b) {
    const n = +b.dataset.drink; const last = this.total; this.total += n; this.col.set(b.dataset.color); this.lv.v = 0.05; this.lv.to = 1; sound.pour(); this.queue += n; this.app.walker.hop(3)
    this.num.textContent = this.total; this.bar.style.setProperty('--n', clamp(this.total / 24) * 100 + '%'); this.bar.classList.toggle('over', this.total >= 12)
    const name = b.textContent.trim().toLowerCase()
    say(this.msg, n === 0 ? (last ? 'Water adds <b>nothing</b> to the pile.' : '<b>No sugar at all.</b> Compare it with the others.') : this.total < 12 ? `One ${name}, <b>${n}</b> teaspoons.` : last < 12 ? `That ${name} takes you past <b>12</b>, the suggested limit for a day.` : `<b>${this.total}</b> teaspoons, well past the suggested limit for a day.`)
  }

  clear () { for (const b of this.bodies) { b.wakeUp(); b.velocity.set(rand(-7, 7), rand(5, 10), rand(1, 7)); b.out = 0.9 } this.queue = 0; this.total = 0; this.num.textContent = 0; this.bar.style.setProperty('--n', '0%'); this.bar.classList.remove('over'); say(this.msg, 'Nothing on the table yet.'); sound.boing() }
  add () {
    if (this.bodies.length >= CUBES) { this.w.removeBody(this.bodies.shift()) }
    const b = new CANNON.Body({ mass: 0.5, shape: new CANNON.Box(new CANNON.Vec3(CS / 2, CS / 2, CS / 2)), linearDamping: 0.05, angularDamping: 0.2, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.4 })
    b.position.set(rand(0.1, 1.1), rand(4.6, 5.4), rand(-0.9, -0.2)); b.velocity.set(0, -2, 0); b.quaternion.setFromEuler(rand(3), rand(3), rand(3)); b.angularVelocity.set(rand(-6, 6), rand(-6, 6), rand(-6, 6))
    b.addEventListener('collide', e => { if (Math.abs(e.contact.getImpactVelocityAlongNormal()) > 1.6) sound.clink() }); this.w.addBody(b); this.bodies.push(b)
  }

  down (hit) {
    const h = hit.ray.intersectObject(this.mesh)[0]; if (h && this.bodies[h.instanceId]) { this.held = this.bodies[h.instanceId]; this.held.wakeUp(); this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -h.point.z); sound.pop(1.5); return true }
    return false
  }

  drag (hit) { if (!this.held) return; if (hit.ray.ray.intersectPlane(this.plane, V)) { this.g.worldToLocal(V); this.held.wakeUp(); const f = v => clamp(v * 14, -15, 15); this.held.velocity.set(f(V.x - this.held.position.x), f(V.y - this.held.position.y), f(V.z - this.held.position.z)) } }
  up () { this.held = null }
  update (dt) {
    const l = Math.max(0.02, this.lv.step(dt)); this.liq.scale.set(1, l, 1); this.liq.material.color.lerp(this.col, 1 - Math.exp(-dt * 9))
    this.wait -= dt; if (this.queue > 0 && this.wait <= 0 && this.near > 0.5) { this.queue--; this.add(); this.wait = 0.07 }
    if (this.bodies.length) {
      this.w.step(1 / 60, Math.min(dt, 0.05), 3)
      for (let k = this.bodies.length - 1; k >= 0; k--) { const b = this.bodies[k]; if (b.out !== undefined) { b.out -= dt; if (b.out < 0) { this.w.removeBody(b); this.bodies.splice(k, 1); continue } } if (b.position.y < -6) { b.position.set(0.6, 4, -0.5); b.velocity.setZero() } }
      for (let k = 0; k < CUBES; k++) { const b = this.bodies[k]; this.mesh.setMatrixAt(k, b ? M.compose(V.copy(b.position), Q.copy(b.quaternion), S3.setScalar(b.out !== undefined ? clamp(b.out * 3) : 1)) : ZERO) }
      this.mesh.instanceMatrix.needsUpdate = true; this.mesh.boundingSphere = null
    }
    this.mesh.count = this.bodies.length
  }
}

// ---------- 4. stress ----------
class Stress extends Stop {
  constructor (app) {
    super(3, app); this.btn = $('#breathe'); this.msg = $('#breathMsg'); this.dots = $$('#breaths i'); this.done = 0; this.held = 0; this.level = 1; this.size = new Spring(1, 60, 9); this.fill = 0
    this.u = { s: { value: 1 }, t: { value: 0 } }
    const m = this.mat = solid('#ff5a52', { roughness: 0.42 })
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uS: this.u.s, uT: this.u.t })
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uS,uT;
float bump(vec3 n){vec3 q=n*4.2+vec3(uT*.5,uT*.3,-uT*.4);float a=sin(q.x)*sin(q.y)*sin(q.z);vec3 w=n*7.5-vec3(uT*.6);float b=sin(w.x+1.3)*sin(w.y)*sin(w.z+.7);return pow(abs(a),.8)*1.25*uS+pow(abs(b),1.4)*.75*uS;}
vec3 push(vec3 n){return n*(1.+bump(n)*.62);}`)
        .replace('#include <beginnormal_vertex>', `vec3 nn=normalize(position);vec3 ta=normalize(cross(nn,abs(nn.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));vec3 tb=cross(nn,ta);float ee=.012;vec3 p0=push(nn);vec3 p1=push(normalize(nn+ta*ee));vec3 p2=push(normalize(nn+tb*ee));vec3 objectNormal=normalize(cross(p1-p0,p2-p0));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=p0*length(position);')
    }
    this.ball = mesh(new THREE.IcosahedronGeometry(0.62, phone ? 20 : 34), m); this.ball.castShadow = true; this.ball.customDepthMaterial = undefined; this.g.add(this.ball)
    const pg = new THREE.PlaneGeometry(0.42, 0.54, 4, 4); const a = pg.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, Math.sin(a.getX(k) * 6) * 0.04); pg.computeVertexNormals()
    this.papers = Array.from({ length: 16 }, (_, k) => { const o = mesh(pg, solid(k % 4 ? '#fffdf6' : '#ffe9a8', { side: THREE.DoubleSide })); o.userData = { a: k / 16 * TAU, r: rand(1.5, 2.7), y: rand(1.6, 4.6), v: rand(0.7, 1.4), k }; this.g.add(o); return o })
    const on = e => { if (e.type === 'keydown' && (e.repeat || (e.key !== ' ' && e.key !== 'Enter'))) return; e.preventDefault(); if (e.pointerId !== undefined) this.btn.setPointerCapture(e.pointerId); this.in = true; this.held = 0; this.btn.classList.add('down'); sound.air(true) }
    const off = () => { if (!this.in) return; this.in = false; this.btn.classList.remove('down'); sound.air(false); if (this.held > 2.4) this.count(); else say(this.msg, 'A little slower. Hold for four seconds.') }
    this.btn.addEventListener('pointerdown', on); this.btn.addEventListener('keydown', on); for (const e of ['pointerup', 'pointercancel', 'keyup', 'blur']) this.btn.addEventListener(e, off)
    this.btn.addEventListener('contextmenu', e => e.preventDefault())
  }

  count () {
    this.done++; this.dots.forEach((d, k) => d.classList.toggle('on', k < this.done))
    if (this.done < 3) { say(this.msg, this.done === 1 ? 'Now breathe out. <b>Two more.</b>' : 'Breathe out again. <b>One more.</b>') } else { say(this.msg, 'The stress hasn’t gone, but it’s <b>easier to handle</b>.'); sound.win(); this.app.walker.cheer(); burst(worldOf(this.ball), 30, [COL.mint, COL.white, COL.yellow]); setTimeout(() => { this.done = 0; this.dots.forEach(d => d.classList.remove('on')) }, 6000) }
    this.level = [1, 0.6, 0.25, 0][Math.min(3, this.done)]; this.calmFor = 14
  }

  leave () { this.level = 1; this.done = 0; this.dots.forEach(d => d.classList.remove('on')) }
  update (dt, t) {
    if (this.in) { this.held += dt; say(this.msg, this.held < 3.8 ? 'Breathe in…' : 'Now let go, slowly.') }
    this.fill = damp(this.fill, this.in ? clamp(this.held / 4) : 0, this.in ? 12 : 1.6, dt); this.btn.style.setProperty('--f', this.fill)
    const lv = this.level * (1 - this.fill * 0.35); this.u.s.value = damp(this.u.s.value, lv, 2.2, dt); if (!calm) this.u.t.value += dt * (0.4 + this.u.s.value * 2.4)
    const s = this.u.s.value; this.size.to = 1 + this.fill * 0.55; const z = this.size.step(dt); this.ball.scale.setScalar(z)
    const j = calm ? 0 : s; this.ball.position.set(-0.3 + Math.sin(t * 31) * 0.03 * j, 3.2 + Math.sin(t * 1.3) * 0.12 + Math.sin(t * 27) * 0.03 * j, 0.5); this.ball.rotation.y += dt * 0.5 * j
    this.mat.color.setStyle('#ff5a52').lerp(tmp.setStyle('#7fd8b4'), 1 - s)
    for (const o of this.papers) {
      const u = o.userData; u.a += dt * u.v * (0.3 + s * 2.1) * (calm ? 0 : 1); const f = smooth(clamp(s * 1.5 - 0.1)); const a = u.a
      V.set(0.5 + Math.cos(a) * u.r, u.y + Math.sin(a * 2.3 + u.k) * 0.4, -0.4 + Math.sin(a) * u.r * 0.6); S3.set(0.0 + (u.k % 4) * 0.02 - 0.75, 1.17 + u.k * 0.012, -0.75)
      o.position.lerpVectors(S3, V, f); o.rotation.set(lerp(-Math.PI / 2, Math.sin(a * 3) * 1.2, f), lerp(0, a * 1.4, f), lerp(u.k * 0.4, Math.cos(a * 2), f))
    }
  }
}
const tmp = new THREE.Color()

// ---------- 5. move ----------
class Move extends Stop {
  constructor (app) {
    super(4, app); this.btn = $('#lap'); this.msg = $('#lapMsg'); this.num = $('#lapNum'); this.ring = $('#lapRing'); this.angle = 0; this.v = 0; this.ballv = 0; this.by = nodes.basketball.position.clone()
    const on = e => { if (e.type === 'keydown' && (e.repeat || (e.key !== ' ' && e.key !== 'Enter'))) return; e.preventDefault(); if (e.pointerId !== undefined) this.btn.setPointerCapture(e.pointerId); this.go = true; this.btn.classList.add('down'); if (this.fin) { this.fin = false } }
    const off = () => { this.go = false; this.btn.classList.remove('down') }
    this.btn.addEventListener('pointerdown', on); this.btn.addEventListener('keydown', on); for (const e of ['pointerup', 'pointercancel', 'keyup', 'blur']) this.btn.addEventListener(e, off); this.btn.addEventListener('contextmenu', e => e.preventDefault())
  }

  down (hit) { if (hit.on(nodes.basketball)) { this.ballv = 8; sound.boing(); return true } return false }
  always (dt) { // the lap keeps its own angle so the planet can spin while the page stays still
    if (this.near > 0.9) {
      const top = calm ? 0.5 : 1.05; this.v = damp(this.v, this.go && !this.fin ? top : 0, this.go ? 2.4 : 3.2, dt); this.angle += this.v * dt
      if (this.angle >= TAU && !this.fin) { this.angle = 0; this.v = 0; this.fin = true; sound.win(); this.app.walker.cheer(); this.app.dog.hop(); burst(new THREE.Vector3(0.5, R + 3.2, 1), 60); say(this.msg, '<b>That’s a day’s worth.</b> It doesn’t have to be all at once.') } else if (this.go && !this.fin) say(this.msg, this.angle < TAU * 0.3 ? 'Keep holding.' : this.angle < TAU * 0.7 ? 'About halfway.' : 'Nearly there.')
      else if (!this.fin && this.angle > 0.2 && this.v < 0.05) say(this.msg, 'Short walks count too.')
    } else { this.v = 0; const near = this.angle > Math.PI ? TAU : 0; this.angle = damp(this.angle, near, 3, dt); if (Math.abs(this.angle - near) < 0.002) this.angle = 0 }
    const f = this.fin ? 1 : clamp(this.angle / TAU); this.num.textContent = Math.round(f * 22); this.ring.style.setProperty('--f', f)
  }

  update (dt) {
    const b = nodes.basketball; b.position.y += this.ballv * dt; this.ballv -= 20 * dt; if (b.position.y < this.by.y) { b.position.y = this.by.y; this.ballv = Math.abs(this.ballv) > 1.2 ? -this.ballv * 0.66 : 0; if (this.ballv) sound.step() } b.rotation.x += this.ballv * dt
  }
}

// ---------- 6. genes ----------
const RUNGS = 20
class Genes extends Stop {
  constructor (app) {
    super(5, app); this.spin = 0.35; this.msg = $('#geneMsg'); const h = this.h = new THREE.Group(); h.position.set(1.3, 1.1, -0.5); this.g.add(h)
    const H = 4.1; const rad = 0.66; const tw = 1.35; const pts = [[], []]
    for (let k = 0; k <= 60; k++) { const f = k / 60; for (const s of [0, 1]) { const a = f * TAU * tw + s * Math.PI; const r = rad * smooth(Math.min(1, f * 6 + 0.12)); pts[s].push(new THREE.Vector3(Math.cos(a) * r, f * H, Math.sin(a) * r)) } }
    const bark = solid('#4db061'); for (const s of [0, 1]) h.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts[s]), 90, 0.085, 10), bark))
    const leaf = new THREE.SphereGeometry(0.16, 14, 10).scale(1.5, 0.35, 0.8).translate(0.2, 0, 0)
    for (let k = 0; k < 18; k++) { const f = 0.1 + k / 18 * 0.9; const a = f * TAU * tw + (k % 2) * Math.PI; const o = mesh(leaf, solid(k % 3 ? '#86cc4f' : '#2c9c7c')); o.position.set(Math.cos(a) * rad, f * H, Math.sin(a) * rad); o.rotation.set(0, -a + rand(-0.6, 0.6), rand(0.2, 0.7)); o.scale.setScalar(rand(0.7, 1.15)); h.add(o) }
    for (const s of [0, 1]) { const tip = mesh(new THREE.SphereGeometry(0.2, 20, 14), solid(s ? COL.yellow : COL.coral)); tip.position.copy(pts[s][60]); h.add(tip) }
    const half = new THREE.CapsuleGeometry(0.075, rad * 0.8, 6, 12).rotateZ(Math.PI / 2).translate(rad * 0.48, 0, 0)
    this.rungs = Array.from({ length: RUNGS }, (_, k) => { const f = 0.12 + k / RUNGS * 0.87; const g = new THREE.Group(); g.position.y = f * H; g.rotation.y = -f * TAU * tw; const a = mesh(half, solid('#fff')); const b = mesh(half, solid('#fff')); b.rotation.y = Math.PI; g.add(a, b); g.userData = { k, sq: new Spring(0, 240, 9), a, b }; h.add(g); return g })
    this.kin = [[-3.2, -0.5, 3, 0.62, 2], [-2.2, -1.15, 3, 0.72, 1], [-1.45, -0.45, 6, 0.5, 4]].map(([x, z, c, s, sh]) => { const w = new Walker(SKINS[c], sh); w.size = s; w.root.position.set(x, Math.sqrt(R * R - x * x - z * z) - R + 0.06, z); w.root.rotation.y = 0.25; this.g.add(w.root); return w })
    this.reach = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4.6)); this.reach.position.y = 2.1; this.reach.visible = false; h.add(this.reach)
    $('#shuffle').addEventListener('click', () => this.deal(true)); this.deal(false)
  }

  deal (loud) {
    const cols = [[COL.coral, COL.yellow], [COL.blue, COL.pink], [COL.yellow, COL.coral], [COL.pink, COL.blue]]
    this.tune = this.rungs.map(r => { const p = r.userData.k < 14 ? pick(cols) : ['#fffaf1', '#fffaf1']; r.userData.a.material.color.set(p[0]); r.userData.b.material.color.set(p[1]); return Math.floor(rand(11)) })
    if (loud) { this.playing = 0; this.pt = 0; this.spin += 3; say(this.msg, 'A different set. <b>Nobody chooses theirs.</b>'); if (!sound.on) this.app.nudgeSound() }
  }

  hit (k) { const u = this.rungs[k].userData; u.sq.s = 9; sound.note(this.tune[k]) }
  down (hit) { let best; for (const r of this.rungs) { const h = hit.ray.intersectObject(r)[0]; if (h && (!best || h.distance < best.d)) best = { d: h.distance, k: r.userData.k } } if (best) { this.hit(best.k); this.last = best.k } this.hold = true; this.px = hit.x; for (const w of this.kin) if (hit.on(w.root)) { w.cheer(); sound.pop(1.4) } return !!best || hit.ray.intersectObject(this.reach).length > 0 }
  drag (hit) { this.spin = (hit.x - this.px) * 0.06 / Math.max(hit.dt, 0.004) * 0.12; this.px = hit.x; for (const r of this.rungs) if (r.userData.k !== this.last && hit.ray.intersectObject(r).length) { this.hit(r.userData.k); this.last = r.userData.k; break } }
  up () { this.hold = false }
  update (dt, t) {
    this.spin = damp(this.spin, calm ? 0 : 0.35, 1.2, dt); this.h.rotation.y += this.spin * dt; this.h.rotation.z = calm ? 0 : Math.sin(t * 0.8) * 0.02
    if (this.playing !== undefined) { this.pt -= dt; if (this.pt <= 0) { this.hit(this.playing++); this.pt = 0.13; if (this.playing >= RUNGS) this.playing = undefined } }
    for (const r of this.rungs) { const u = r.userData; const q = u.sq.step(dt); r.scale.set(1, 1 + q * 1.6, 1 + q * 1.6); r.position.y += 0; const glow = clamp(Math.abs(q) * 1.5) + (u.k >= 8 && u.k < 14 && !calm ? (Math.sin(t * 2.4 - u.k * 0.5) * 0.5 + 0.5) * 0.35 : 0); for (const m of [u.a, u.b]) { m.material.emissive.copy(m.material.color); m.material.emissiveIntensity = glow } }
    for (const w of this.kin) { w.look.copy(this.app.look); w.update(dt, t) }
  }
}

// ---------- 7. food noise ----------
class Noise extends Stop {
  constructor (app) {
    super(6, app); this.in = $('#volume'); this.msg = $('#noiseMsg'); this.vol = 0.9; this.k = 0.9; this.cr = 0; this.base = nodes.radio.position.clone(); this.bq = nodes.radio.quaternion.clone()
    const kinds = ['fBurger', 'fDonut', 'fFries', 'fPizza', 'fIce', 'fCake']
    this.food = Array.from({ length: 13 }, (_, k) => { const o = mesh(nodes[kinds[k % 6]].geometry, paint); scene.add(o); o.userData = { k, a: k / 13 * TAU * 2.4, r: 1.15 + (k % 3) * 0.42, y: rand(1.0, 2.9), v: rand(0.7, 1.3), s: new Spring(0, 130, 11), from: 0 }; return o })
    const rg = new THREE.TorusGeometry(0.6, 0.035, 8, 48); this.waves = Array.from({ length: 4 }, (_, k) => { const o = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, toneMapped: false })); o.position.set(0.48, 1.14, 0.75); o.userData.o = k / 4; nodes.radio.add(o); o.position.set(-0.72, 1.14, 0.75); return o })
    this.in.addEventListener('input', () => this.set(this.in.value / 10)); this.set(0.9, true)
  }

  set (v, quiet) {
    const was = Math.round(this.vol * 10); this.vol = clamp(v); const n = Math.round(this.vol * 10); this.in.value = n; this.in.style.setProperty('--f', n * 10 + '%'); if (n !== was) sound.tick()
    this.in.setAttribute('aria-valuetext', n === 0 ? 'silent' : n + ' of 10')
    say(this.msg, n > 7 ? 'Donut? Fries? Is there cake? <b>What about now?</b>' : n > 4 ? 'Still there, but you can hear yourself think.' : n > 1 ? 'A murmur. Most of the evening is yours again.' : '<b>Quiet.</b> Dinner was enough.')
    if (!quiet && n <= 1 && was > 1) { this.app.walker.cheer(); sound.win() }
  }

  down (hit) { if (hit.on(nodes.knob) || hit.on(nodes.radio)) { this.sx = hit.x; this.sy = hit.y; this.sv = this.vol; this.held = true; return true } const f = this.food.find(o => o.visible && hit.on(o)); if (f) { f.userData.s.s = -14; f.userData.a += 1.5; sound.pop(1.3); return true } return false }
  drag (hit) { if (this.held) this.set(this.sv + (hit.x - this.sx) * 0.9 - (hit.y - this.sy) * -0.5) }
  up () { this.held = false }
  rest () { for (const o of this.food) { o.visible = false; o.userData.s.v = o.userData.s.s = 0 } }
  update (dt, t) {
    this.k = damp(this.k, this.vol, 10, dt); const v = this.k * this.near; nodes.knob.rotation.z = lerp(2.3, -2.3, this.k)
    const sh = calm ? 0 : v * v; nodes.radio.position.y = this.base.y + Math.abs(Math.sin(t * 12)) * 0.1 * sh; nodes.radio.quaternion.copy(this.bq).multiply(Q.setFromEuler(E.set(0, 0, Math.sin(t * 21) * 0.02 * sh)))
    this.cr -= dt; if (this.near > 0.8 && this.vol > 0.1 && this.cr < 0) { this.cr = rand(0.05, 0.2) / this.vol; sound.crackle(this.vol) }
    for (const w of this.waves) { w.userData.o = (w.userData.o + dt * (0.5 + v * 0.5)) % 1; const o = w.userData.o; w.scale.setScalar(0.7 + o * 1.5); w.position.z = 0.72 + o * 0.9; w.material.opacity = (1 - o) * this.k * 0.9; w.visible = !calm && this.k > 0.04 }
    const c = this.app.walker.root.position
    for (const o of this.food) {
      const u = o.userData; u.s.to = this.near > 0.55 && (this.vol - 0.16) * 16 > u.k ? 0.82 : 0; const s = u.s.step(dt); o.visible = s > 0.02; if (!o.visible) continue
      u.a += dt * u.v * (0.35 + v * 1.5) * (calm ? 0 : 1); o.position.set(c.x + Math.cos(u.a) * u.r, c.y + u.y + Math.sin(t * 2 + u.k) * 0.12, c.z + Math.sin(u.a) * u.r * 0.75); o.rotation.set(Math.sin(t + u.k) * 0.2, Math.sin(u.a) * 0.6, Math.sin(t * 2.2 + u.k) * 0.25); o.scale.setScalar(s)
    }
  }
}

export const makeStops = app => [new Sleep(app), new Street(app), new Lunch(app), new Stress(app), new Move(app), new Genes(app), new Noise(app)]
export { planet }
