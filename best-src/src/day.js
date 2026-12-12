// The small 3D view inside "Causes": one planet, seven places, driven by the tabs.
import * as THREE from 'three'
import * as W from './world.js'
import { Walker, Dog, SKINS } from './walker.js'
import { makeStops } from './stops.js'
import { R, N, TAU, clamp, lerp, damp, smooth, ground, $, calm, Spring } from './util.js'
import { sound } from './sound.js'

const LAST = 6 // the planet has eight places, the page uses seven
const CENTRE = [0.5, 0.35, 0.75, 0.35, 0.35, 0.1, 0.35]
const places = [[-1.2, 1.65], [0.1, 1.65], [-1.75, 1.65], [-0.5, 1.7], [-0.2, 1.65], [-0.55, 1.75], [-1.55, 1.75]]

export async function start (frame) {
  const canvas = $('#world', frame); const { scene, camera, planet } = W
  W.init(canvas); const renderer = W.renderer; await W.load(() => {})
  const app = { look: new THREE.Vector2(), shake: () => {}, nudgeSound: () => {} }
  const rider = new THREE.Group(); scene.add(rider); const walker = app.walker = new Walker(SKINS[0], 0); walker.main = true; const dog = app.dog = new Dog(); rider.add(walker.root, dog.root)
  const stops = app.stops = makeStops(app); const move = stops[4]

  let want = 0; let p = 0; let t = 0; let last = 0; let total = 0; let face = 0; let dogHere = false; let dogX = 2; let dogF = 0; let act = -1; let on = true; let hold = false; let quality = 1; let slow = 0.016; let warm = 0; let fw = 1; let fh = 1
  const size = () => { fw = frame.clientWidth || 1; fh = frame.clientHeight || 1; const dpr = Math.min(devicePixelRatio || 1, W.phone ? 1.75 : 2) * quality; renderer.setPixelRatio(dpr); renderer.setSize(fw, fh, false); camera.aspect = fw / fh; camera.updateProjectionMatrix(); W.starSize(dpr) }
  new ResizeObserver(size).observe(frame); size()

  // pointer
  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); let seen = false; let down = null; const at = new THREE.Vector3(); const ball = new THREE.Sphere(new THREE.Vector3(), R)
  const hit = { ray, x: 0, y: 0, dt: 0.016, on: o => o && o.visible !== false && ray.intersectObject(o, true).length > 0 }
  const aim = e => { const b = canvas.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height * 2 - 1)); ray.setFromCamera(mouse, camera); hit.x = mouse.x; hit.y = mouse.y }
  canvas.addEventListener('pointerdown', e => { aim(e); seen = true; const s = Math.abs(p - Math.round(p)) < 0.3 ? stops[Math.round(p)] : null; const took = s && s.down(hit); down = { x: e.clientX, y: e.clientY, s: took ? s : null }; if (took) { canvas.setPointerCapture(e.pointerId); frame.classList.add('grabbing') } })
  addEventListener('pointermove', e => { if (!on || (e.pointerType === 'touch' && !down)) return; aim(e); seen = true; if (down?.s) down.s.drag(hit) }, { passive: true })
  const end = e => { if (!down) return; aim(e); frame.classList.remove('grabbing'); if (down.s) down.s.up(hit); else if (e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) { if (hit.on(walker.root)) walker.cheer(); else if (dog.root.visible && hit.on(dog.root)) dog.hop(); else if (ray.ray.intersectSphere(ball, at)) { W.plant(at); sound.pop(1.1) } } down = null }
  addEventListener('pointerup', end); addEventListener('pointercancel', end)
  $('#sound', frame).addEventListener('click', e => { const v = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', v); e.currentTarget.textContent = v ? 'Sound on' : 'Sound off' })

  const lie = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.95).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))))
  const stand = new THREE.Quaternion(); const Y = new THREE.Vector3(0, 1, 0); const spot = new THREE.Vector3(); const scr = new THREE.Vector3(); const bedAt = new THREE.Vector3(-0.1, R + 0.98, -0.4)
  function tick (dt, draw) {
    t += dt; hit.dt = dt
    // ease towards the chosen place at a walking pace that stretches for longer trips
    if (calm) p = want; else { const d = want - p; const v = Math.min(Math.abs(d) * 2.6, 1.5) * dt; p = Math.abs(d) < 0.002 ? want : p + Math.sign(d) * Math.min(v, Math.abs(d)) }
    move.near = clamp(1 - Math.abs(p - 4)); move.always(dt)
    const ang = p * TAU / N + move.angle; let d = ang - total; if (Math.abs(d) > Math.PI) d = 0; total = ang; const speed = dt ? clamp(d / dt * R, -9, 9) : 0
    planet.rotation.z = ang
    for (let i = 0; i < N; i++) { const a = Math.abs(((ang - i * TAU / N + Math.PI) % TAU + TAU) % TAU - Math.PI); W.nodes['S' + i].visible = a < 1.35 }
    for (const s of stops) { s.near = clamp(1 - Math.abs(p - s.i)); if (s.near > 0) s.update(dt, t); else if (s.was) s.rest(); s.was = s.near > 0 }
    const n = Math.round(p); if (n !== act) { stops[act]?.leave(); act = n; stops[act]?.arrive(); sound.mood([0, 0, 5, 5, 7, 3, -2][act]) }

    const i0 = clamp(Math.floor(p), 0, LAST); const i1 = Math.min(LAST, i0 + 1); const f = smooth(p - i0); const A = places[i0]; const B = places[i1]
    const narrow = camera.aspect < 1.15; const x = lerp(A[0], B[0], f) * (narrow ? 0.85 : 1); const z = lerp(A[1], B[1], f)
    spot.set(x, ground(x, z), z); face = damp(face, Math.abs(speed) > 0.3 ? Math.sign(speed) * 1.2 : 0.22 + app.look.x * 0.25, 8, dt); stand.setFromAxisAngle(Y, face)
    const bed = smooth((1 - p - 0.62) / 0.3); if (bed > 0) { spot.lerp(bedAt, bed); spot.y += Math.sin(bed * Math.PI) * 1.3; stand.slerp(lie, bed) }
    walker.root.position.copy(spot); walker.root.quaternion.copy(stand); if (bed < 0.5) walker.sleep = damp(walker.sleep, 0, 9, dt)
    walker.arms = damp(walker.arms, act === 6 && stops[6].vol > 0.55 && stops[6].near > 0.7 ? 0.8 : 0, 7, dt)
    scr.copy(spot); scr.y += 1.2; scr.project(camera); if (seen && !W.phone) app.look.set(clamp((mouse.x - scr.x) * 1.2, -1, 1), clamp((mouse.y - scr.y) * 1.2, -1, 1)); else app.look.set(Math.sin(t * 0.6) * 0.5, 0)
    walker.look.copy(app.look); walker.update(dt, t, bed > 0.3 ? 0 : speed)

    if (!dogHere && p > 3.95) { dogHere = true; dogX = 2.2; dog.hop() }
    if (dogHere) { const goal = spot.x - 1.55 * (Math.abs(speed) > 0.4 ? Math.sign(speed) : 1) * (1 - bed * 0.9); dogX = damp(dogX, goal, 2.4, dt); dog.root.visible = true; dog.root.position.set(dogX, ground(dogX, 2.35), 2.35); dogF = damp(dogF, Math.abs(speed) > 0.4 ? (speed > 0 ? 0 : Math.PI) : dogX > spot.x ? 3.6 : -0.4, 7, dt); dog.root.rotation.set(0, dogF, -dogX / R); dog.o.rotation.y = 0; dog.update(dt, t, speed + (goal - dogX) * 0.6, Math.abs(speed) < 0.3 && Math.abs(goal - dogX) < 0.3) } else { const a = 4 * TAU / N - ang + 2.3 / R; const rr = ground(0, 1.9); dog.root.visible = Math.cos(a) > 0.1; dog.root.position.set(Math.sin(a) * rr, Math.cos(a) * rr, 1.9); dog.root.rotation.set(0, 0, -a); dog.o.rotation.y = Math.PI - 0.5; dog.update(dt, t, 0, true) }

    W.setDay(p, t, 0.5); W.moveClouds(dt, ang, t, 1); W.growFlowers(dt); W.moveBits(dt)
    const K = 2 * Math.tan(camera.fov * Math.PI / 360); const H = Math.max(9.6, 10.4 / camera.aspect); const cx = lerp(CENTRE[i0], CENTRE[i1], f); const cy = R + 2.0 - (H - 9.6) * 0.12; const trip = Math.sin((p % 1) * Math.PI)
    camera.position.set(cx, cy + 3, H / K * (1 + trip * 0.12 + clamp(move.v) * 0.2)); camera.lookAt(cx, cy, 0); W.shadowSpan(11)
    if (draw) renderer.render(scene, camera)
  }
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting }).observe(frame)
  function loop (now) {
    requestAnimationFrame(loop); const raw = (now - last) / 1000 || 0.016; last = now; if (!on || hold || document.hidden) return
    if (raw < 0.25) { warm += raw; if (warm > 3) { slow = lerp(slow, raw, 0.03); if (slow > 0.026 && quality > 0.55) { quality -= 0.15; slow = 0.016; warm = 1; size() } } }
    tick(Math.min(0.05, raw), true)
  }
  tick(0.016, false); await renderer.compileAsync(scene, camera); tick(0.016, true); frame.classList.add('ready'); requestAnimationFrame(loop)
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); hold = true; frame.classList.remove('ready') })
  return { go: i => { want = i }, app, W, THREE, skip: s => { hold = true; for (let i = 0; i < s * 60; i++) tick(1 / 60, i > s * 60 - 2); return p }, play: () => { hold = false } }
}
void Spring
