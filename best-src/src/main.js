import * as THREE from 'three'
import * as W from './world.js'
import { Walker, Dog, SKINS } from './walker.js'
import { makeStops, Crowd } from './stops.js'
import { R, N, TAU, clamp, lerp, damp, smooth, ground, $, $$, calm, Spring } from './util.js'
import { sound } from './sound.js'
import { page } from './page.js'

const root = document.documentElement
const canvas = $('#world'); const title = $('#title'); const hud = $('#hud'); const clockEl = $('#clock'); const after = $('#after')
const { scene, camera, planet } = W
const app = { look: new THREE.Vector2(), labels: [], ready: false }
const store = { get: k => { try { return localStorage.getItem('planet-' + k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem('planet-' + k, v) } catch {} } }

// ---------- scroll: which part of the day are we in ----------
const legs = $$('[data-leg]'); let marks = []; let vh = innerHeight; let vw = innerWidth
function measure () {
  vw = innerWidth; vh = $('#ruler').offsetHeight || innerHeight
  marks = legs.map(s => { const t = s.offsetTop; return [t, t + Math.max(0, s.offsetHeight - vh)] }) // [arrives, leaves]
}
function progress () {
  const y = scrollY; if (y <= marks[0][1]) return -1
  for (let i = 0; i < marks.length; i++) {
    if (y < marks[i][0]) { const a = marks[i - 1][1]; return i - 2 + (y - a) / (marks[i][0] - a) }
    if (y <= marks[i][1]) return i - 1
  }
  return marks.length - 2
}
const goTo = i => scrollTo({ top: marks[i + 1][0] + 2, behavior: calm ? 'auto' : 'smooth' })

// ---------- page only, when 3D is not available ----------
function flat () { root.classList.remove('ready'); root.classList.add('flat'); $('#load')?.remove() }

let renderer, walker, dog, stops, crowd, rider
let p = -1; let t = 0; let last = 0; let spin = 0.25; let spinV = 0.05; let total = 0; let shake = 0; const pop = new Spring(0, 60, 8); let dirty = true
const cam = { x: 0, y: R, d: 60, up: 4 }; const par = new THREE.Vector2(); const mouse = new THREE.Vector2(0, 0); let seen = false

app.shake = v => { if (!calm) shake = Math.max(shake, v) }
app.label = (text, obj, at, stop) => { const el = document.createElement('span'); el.className = 'tag'; el.textContent = text; $('#tags').append(el); app.labels.push({ el, obj, at, stop }) }
app.nudgeSound = () => { const b = $('#sound'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge') }

function frames (wide) {
  const tall = vw / vh < 0.95; const asp = vw / vh; const K = 2 * Math.tan(camera.fov * Math.PI / 360)
  const hero = tall ? { x: 0, y: 8.2, d: 31 / asp / K, up: 9 } : { x: 0, y: 12.4, d: Math.max(36.5 / K, 61 / asp / K), up: 5 }
  const stop = tall ? { x: 0.55, y: R - 2.0, d: Math.max(8.6 / asp, 15.5) / K, up: 4.6 } : { x: asp > 1.35 ? -2.9 : -2.5, y: R + 2.05, d: Math.max(10.6, 17.6 / asp) / K, up: 3 }
  const people = tall ? { x: 0, y: R - 3.4, d: 14.5 / asp / K, up: 15 } : { x: asp > 1.35 ? -3.9 : -2.5, y: R + 1.1, d: Math.max(13.5, 21 / asp) / K, up: 8.5 }
  if (tall) hero.y = 5.6 + clamp(asp - 0.5, 0, 0.4) * 20
  return { hero, stop, people, tall }
}
let F
function size () {
  measure(); F = frames(); const dpr = Math.min(devicePixelRatio || 1, W.phone ? 1.75 : 2) * quality
  renderer.setPixelRatio(dpr); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; camera.updateProjectionMatrix(); W.starSize(dpr); dirty = true
}

// ---------- pointer ----------
const ray = new THREE.Raycaster(); const hit = { ray, x: 0, y: 0, dt: 0.016, on: o => o && o.visible !== false && ray.intersectObject(o, true).length > 0 }
const aim = e => { const b = canvas.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height * 2 - 1)); ray.setFromCamera(mouse, camera); hit.x = mouse.x; hit.y = mouse.y }
let down = null; const ball = new THREE.Sphere(); const at = new THREE.Vector3()
const here = () => { const i = Math.round(p); return i >= 0 && i < N && Math.abs(p - i) < 0.35 ? stops[i] : null }
function poke (e, planting) {
  if (hit.on(walker.root)) { walker.cheer(); sound.pop(1.1); return true }
  if (dog.root.visible && hit.on(dog.root)) { dog.hop(); return true }
  if (p > 7.6 && crowd.down(hit)) return true
  if (planting) { ball.center.copy(planet.position); ball.radius = R * planet.scale.x; if (ray.ray.intersectSphere(ball, at)) { W.plant(at); sound.pop(0.9 + Math.random() * 0.7); return true } }
  return false
}
function pointers () {
  canvas.addEventListener('pointerdown', e => { aim(e); seen = true; const s = here(); const took = s && s.down(hit); down = { x: e.clientX, y: e.clientY, lx: e.clientX, s: took ? s : null, t: performance.now(), moved: 0 }; if (took || p < -0.5) { canvas.setPointerCapture(e.pointerId) } if (took) root.classList.add('grabbing') })
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && !down) return; aim(e); seen = true
    if (!down) { canvas.classList.toggle('can', false); return }
    const dx = e.clientX - down.lx; down.lx = e.clientX; down.moved += Math.abs(dx)
    if (down.s) down.s.drag(hit); else if (p < -0.4) { spinV = clamp(spinV * 0.4 - dx / vw * 14, -5, 5) * 0.6 + spinV * 0; spin -= dx / vw * 2.6 }
  })
  const end = e => {
    if (!down) return; aim(e); root.classList.remove('grabbing'); if (down.s) down.s.up(hit)
    else if (e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) poke(e, true); down = null
  }
  addEventListener('pointerup', end); addEventListener('pointercancel', end)
}

// ---------- every frame ----------
const lie = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.95).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))))
const stand = new THREE.Quaternion(); const Y = new THREE.Vector3(0, 1, 0); const spot = new THREE.Vector3(); const scr = new THREE.Vector3(); const bedAt = new THREE.Vector3(-0.1, R + 0.98, -0.4)
const places = [[-1.2, 1.65], [0.1, 1.65], [-1.75, 1.65], [-0.5, 1.7], [-0.2, 1.65], [-0.55, 1.75], [-1.55, 1.75], [-2.35, 1.6]]
const SHIFT = [0.45, 0.2, 0.75, 0.3, 0.2, 0.35, 0.5, 1.15] // phones are narrow, so each stop gets its own centre
let face = 0; let dogHere = false; let dogX = -2; let lastMin = -1; let act = -2
function frame (now) {
  requestAnimationFrame(frame); if (!app.ready || app.hold) return
  const raw = (now - last) / 1000 || 0.016; const dt = Math.min(0.05, raw); last = now; if (raw < 0.25) meter(dt) // a tab in the background is not a slow device
  const top = after.getBoundingClientRect().top; root.classList.toggle('past', top < vh * 0.1); if (top < -vh * 0.12 || document.hidden) return
  tick(dt, true)
}
function tick (dt, draw) {
  t += dt; hit.dt = dt
  const want = progress(); p = calm ? want : damp(p, want, 7.5, dt); if (Math.abs(p - want) < 0.0004) p = want
  const inHero = 1 - smooth(clamp(p + 1)); const toCrowd = smooth((p - 7.12) / 0.75)

  // the planet
  spinV = damp(spinV, calm ? 0 : 0.075, down && p < -0.4 ? 5 : 1.1, dt); if (p < -0.02) spin += spinV * dt
  if (!down) spin = ((spin + Math.PI) % TAU + TAU) % TAU - Math.PI
  const move = stops[4]; move.near = clamp(1 - Math.abs(p - 4)); move.always(dt)
  const k = clamp(p, 0, N - 1); const ang = k * TAU / N + spin * inHero + move.angle; let d = ang - total; if (Math.abs(d) > Math.PI) d = 0; total = ang
  const speed = dt ? clamp(d / dt * R, -9, 9) : 0
  planet.rotation.z = ang; const size_ = Math.max(0.001, pop.step(dt))
  const s = size_ * lerp(1, 0.15, toCrowd); planet.scale.setScalar(s); planet.position.set(lerp(0, F.tall ? 3.4 : 7.2, toCrowd), lerp(0, R + (F.tall ? 8.6 : 3.4), toCrowd) + Math.sin(toCrowd * Math.PI) * 5, lerp(0, -10, toCrowd))
  rider.position.copy(planet.position); rider.scale.copy(planet.scale)
  for (let i = 0; i < N; i++) { let a = Math.abs(((ang - i * TAU / N + Math.PI) % TAU + TAU) % TAU - Math.PI); stops[i].g.visible = p < 0 || p > 7.02 || move.angle > 0.01 || a < 1.35 }

  // the stops
  const now_ = Math.round(p)
  for (const s of stops) { s.near = clamp(1 - Math.abs(p - s.i)); if (s.near > 0) s.update(dt, t); else if (s.was) s.rest(); s.was = s.near > 0; s.el.style.setProperty('--o', smooth((s.near - 0.55) / 0.35)); s.el.style.setProperty('--way', p < s.i ? 1 : -1) }
  if (now_ !== act) { if (stops[act]) stops[act].leave(); act = now_; if (stops[act]) stops[act].arrive(); $$('#days a').forEach((a, i) => i === act ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')); sound.mood([0, 0, 0, 5, 5, 7, 3, -2, -4, 0][act + 1] || 0) }

  // the walker
  const i0 = clamp(Math.floor(p), 0, N - 1); const i1 = Math.min(N - 1, i0 + 1); const f = smooth(clamp(p) ? p - i0 : 0); const A = places[i0]; const B = places[i1]
  let x = lerp(A[0], B[0], f); let z = lerp(A[1], B[1], f); x = lerp(x, 0, Math.max(inHero, toCrowd)); z = lerp(z, 0.4, toCrowd); if (F.tall) x *= 0.8
  spot.set(x, ground(x, z), z); const moving = clamp(Math.abs(speed) / 1.2)
  face = damp(face, moving > 0.25 ? Math.sign(speed) * lerp(1.2, 0.55, inHero) : 0.22 + app.look.x * 0.25, 8, dt); stand.setFromAxisAngle(Y, face)
  const bed = smooth((1 - Math.abs(p) - 0.62) / 0.3); if (bed > 0) { spot.lerp(bedAt, bed); spot.y += Math.sin(bed * Math.PI) * 1.3; stand.slerp(lie, bed) }
  walker.root.position.copy(spot); walker.root.quaternion.copy(stand); if (bed < 0.5) walker.sleep = damp(walker.sleep, 0, 9, dt)
  walker.arms = damp(walker.arms, act === 6 && stops[6].vol > 0.55 && stops[6].near > 0.7 ? 0.8 : 0, 7, dt)
  scr.copy(spot).multiplyScalar(rider.scale.x).add(rider.position); scr.y += 1.2; scr.project(camera); app.look.set(clamp((mouse.x - scr.x) * 1.6, -1, 1), clamp((mouse.y - scr.y) * 1.6, -1, 1)); if (!seen || W.phone) app.look.set(Math.sin(t * 0.6) * 0.5, 0)
  walker.size = lerp(1, 2, inHero); walker.look.copy(app.look); walker.update(dt, t, bed > 0.3 ? 0 : speed)

  // the dog waits at the fifth stop, then follows you for good
  if (!dogHere && p > 3.95) { dogHere = true; dogX = 2.2; dog.hop(); sound.boing() }
  if (dogHere) { const goal = spot.x - 1.55 * (Math.abs(speed) > 0.4 ? Math.sign(speed) : 1) * (1 - bed * 0.9); dogX = damp(dogX, F.tall ? goal * 0.9 : goal, 2.4, dt); const dz = lerp(2.35, 0.8, Math.max(inHero, toCrowd)); dog.root.visible = true; dog.root.position.set(dogX, ground(dogX, dz), dz); dogF = damp(dogF, Math.abs(speed) > 0.4 ? (speed > 0 ? 0 : Math.PI) : dogX > spot.x ? 3.6 : -0.4, 7, dt); dog.root.rotation.set(0, dogF, -dogX / R); dog.update(dt, t, speed + (goal - dogX) * 0.6, Math.abs(speed) < 0.3 && Math.abs(goal - dogX) < 0.3) } else { const a = 4 * TAU / N - ang + 2.3 / R; const rr = ground(0, 1.9); dog.root.visible = Math.cos(a) > 0.1; dog.root.position.set(Math.sin(a) * rr, Math.cos(a) * rr, 1.9); dog.root.rotation.set(0, 0, -a); dog.o.rotation.y = Math.PI - 0.5; dog.update(dt, t, 0, true) }
  if (dogHere) dog.o.rotation.y = 0

  crowd.update(dt, t, smooth((p - 7.35) / 0.5))

  // sky, camera, light
  const min = W.setDay(p, t, F.tall ? 0.42 : 1); const m5 = Math.round(min / 5) * 5
  if (m5 !== lastMin) { lastMin = m5; const h = Math.floor(m5 / 60) % 24; clockEl.textContent = `${h % 12 || 12}:${String(m5 % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; hud.style.setProperty('--day', clamp((m5 - 390) / 1035)) }
  W.moveClouds(dt, ang, t, size_ * (1 - toCrowd)); W.growFlowers(dt); W.moveBits(dt)
  const g = (key) => lerp(lerp(F.stop[key], F.hero[key], inHero), F.people[key], toCrowd); for (const q in cam) cam[q] = g(q); if (F.tall) cam.x = lerp(SHIFT[i0], SHIFT[i1], f) * (1 - inHero) * (1 - toCrowd)
  const trip = p > 0 && p < 7 ? Math.sin((p % 1) * Math.PI) : 0; cam.d *= 1 + trip * 0.13 + clamp(move.v) * 0.2
  par.x = damp(par.x, W.phone || calm ? 0 : mouse.x, 3, dt); par.y = damp(par.y, W.phone || calm ? 0 : mouse.y, 3, dt); shake = damp(shake, 0, 9, dt)
  const far = lerp(0.55, 2.2, inHero); camera.position.set(cam.x + par.x * far + Math.sin(t * 60) * shake, cam.y + cam.up + par.y * far * 0.5 + Math.cos(t * 71) * shake, cam.d); camera.lookAt(cam.x, cam.y, 0)
  W.shadowSpan(lerp(lerp(F.tall ? 8 : 12, 21, inHero), 10, toCrowd))
  hud.classList.toggle('show', p > -0.55 && p < 7.9); title.style.transform = `translate3d(0, ${-scrollY * 0.8}px, 0)`; title.style.opacity = clamp(1 - (p + 1) * 2.2)

  for (const l of app.labels) { const o = smooth((stops[l.stop].near - 0.75) / 0.2); if (o > 0) { l.obj.localToWorld(scr.copy(l.at)).project(camera); l.el.style.transform = `translate(${(scr.x * 0.5 + 0.5) * vw}px, ${(0.5 - scr.y * 0.5) * vh}px) translate(-50%, -100%)` } l.el.style.opacity = o }
  if (draw) renderer.render(scene, camera)
}
let dogF = 0

// if the device struggles, draw fewer pixels rather than fewer frames
let quality = 1; let slow = 0; let warm = 0
function meter (dt) { warm += dt; if (warm < 3) return; slow = lerp(slow, dt, 0.03); if (slow > 0.026 && quality > 0.55) { quality -= 0.15; slow = 0.016; warm = 1; size() } }

/** a picture of the visitor's own planet for the postcard */
app.photo = (w, h) => {
  if (!app.ready) return null
  const keep = { p: camera.position.clone(), q: camera.quaternion.clone(), a: camera.aspect, r: planet.rotation.z, s: planet.scale.x, pos: planet.position.clone(), dpr: renderer.getPixelRatio() }
  const vis = crowd.g.visible; crowd.g.visible = false; planet.scale.setScalar(1); planet.position.set(0, 0, 0); planet.rotation.z = TAU / N * 1.52; rider.scale.setScalar(1); rider.position.set(0, 0, 0); for (const s of stops) s.g.visible = true
  const sz = walker.size; walker.size = 1.25; walker.sleep = 0; walker.arms = 0; walker.jump = walker.jv = 0; walker.root.position.set(0.8, ground(0.8, 1.6), 1.6); walker.root.quaternion.setFromAxisAngle(Y, 0.1); walker.wave = 1; walker.look.set(0, 0); walker.update(0.016, t, 0); dog.root.visible = true; dog.root.position.set(-1.3, ground(-1.3, 2.2), 2.2); dog.root.rotation.set(0, -0.5, 0)
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.set(0, R + 3.4, 21); camera.lookAt(0, R + 0.9, 0); camera.updateProjectionMatrix(); W.setDay(1.4, t, 1); W.sunDisc.visible = false; W.shadowSpan(14); renderer.render(scene, camera)
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0)
  crowd.g.visible = vis; planet.scale.setScalar(keep.s); planet.position.copy(keep.pos); planet.rotation.z = keep.r; walker.size = sz; camera.position.copy(keep.p); camera.quaternion.copy(keep.q); renderer.setPixelRatio(keep.dpr); size(); W.setDay(p, t, 1); renderer.render(scene, camera); return c
}

// ---------- start ----------
function choosers () {
  const sk = $('#skins'); const sh = $('#shapes'); let c = +(store.get('skin') ?? 0); let f = +(store.get('shape') ?? 0)
  const names = ['Coral', 'Yellow', 'Blue', 'Green', 'Pink', 'Brown', 'Sand', 'Violet']
  const draw = () => { $$('button', sk).forEach((b, i) => b.setAttribute('aria-pressed', i === c)); $$('button', sh).forEach((b, i) => b.setAttribute('aria-pressed', i === f)); root.style.setProperty('--skin', SKINS[c]) }
  SKINS.forEach((col, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', col); b.setAttribute('aria-label', names[i]); b.onclick = () => { c = i; store.set('skin', i); if (walker) { walker.skin = col; walker.cheer() } sound.pop(1 + i * 0.07); draw() }; sk.append(b) })
  $$('button', sh).forEach((b, i) => { b.onclick = () => { f = i; store.set('shape', i); if (walker) { walker.shape = i; walker.hop() } sound.boing(); draw() } }); draw(); return () => [c, f]
}
const chosen = choosers()
$('#sound').addEventListener('click', e => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); $('span', e.currentTarget).textContent = on ? 'Sound on' : 'Sound off' })
$('#start').addEventListener('click', e => { e.preventDefault(); goTo(0); walker?.cheer() })
$$('#days a').forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); goTo(i); sound.tick() }))
page(app)

async function boot () {
  try { const c = document.createElement('canvas'); if (!c.getContext('webgl2') || /[?&]flat/.test(location.search)) throw new Error('no 3D') } catch { return flat() }
  try {
    W.init(canvas); renderer = W.renderer
    await W.load(v => $('#load')?.style.setProperty('--f', v))
    const [c, f] = chosen(); rider = new THREE.Group(); scene.add(rider); walker = app.walker = new Walker(SKINS[c], f); walker.main = true; dog = app.dog = new Dog(); rider.add(walker.root, dog.root)
    stops = app.stops = makeStops(app); crowd = app.crowd = new Crowd(app)
    size(); pointers(); addEventListener('resize', size); new ResizeObserver(measure).observe(document.body)
    p = progress(); total = clamp(p, 0, 7) * TAU / N; await renderer.compileAsync(scene, camera)
    app.ready = true; root.classList.add('ready'); last = performance.now(); pop.to = 1; $('#load')?.remove(); sound.pop(); app.onready?.()
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); app.ready = false; flat() })
    requestAnimationFrame(frame)
  } catch (e) { console.error(e); flat() }
}
if (/[?&]debug/.test(location.search)) window.app = Object.assign(app, { skip: s => { app.hold = true; for (let i = 0; i < s * 60; i++) tick(1 / 60, i > s * 60 - 2); return p }, THREE, W, goTo, jump: i => { scrollTo(0, marks[i + 1][0] + 2); p = i }, get p () { return p } })
measure(); boot()
