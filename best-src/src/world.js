// The stage: renderer, sky, light, the planet and everything that is not a stop.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { R, N, TAU, clamp, lerp, smooth, rand, pick, calm } from './util.js'

export const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches
export const COL = { coral: '#ff6f5f', yellow: '#ffc93c', blue: '#3f7ff2', navy: '#26346e', pink: '#ffa3bd', cream: '#fff0d6', white: '#fffaf1', leaf: '#4db061', mint: '#9fe3cf', orange: '#ff9440', teal: '#2c9c7c' }

export const scene = new THREE.Scene()
export const camera = new THREE.PerspectiveCamera(35, 1, 1, 220)
export let renderer
export const planet = new THREE.Group(); scene.add(planet)
export const nodes = {}

// vertex colours already hold the paint and the soft shading from Blender
export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 })
export const solid = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, ...o })
export const tinted = c => new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.6 })

const sun = new THREE.DirectionalLight('#fff', 3)
const hemi = new THREE.HemisphereLight('#fff', '#9fc98a', 1.2)

export function init (canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearAlpha(0)
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 5
  scene.add(sun, sun.target, hemi)
  // a plain studio for soft reflections
  const env = new THREE.Scene(); env.background = new THREE.Color('#dfe9f5')
  const p = (c, x, y, z, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m) }
  p('#fff', 3, 5, 4, 4); p('#ffe9c7', -5, 2, 2, 3); p('#8fb0ff', 0, -5, 0, 6)
  const gen = new THREE.PMREMGenerator(renderer); scene.environment = gen.fromScene(env, 0.06).texture; scene.environmentIntensity = 0.32
}

export async function load (onProgress) {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder)
  const big = renderer.capabilities.maxTextureSize >= 8192 && !phone
  let a = 0; let b = 0; const tell = () => onProgress(a * 0.7 + b * 0.3)
  const [g, tex] = await Promise.all([
    l.loadAsync(phone ? 'world-small.glb' : 'world.glb', e => { a = e.total ? e.loaded / e.total : 0.5; tell() }).then(r => { a = 1; tell(); return r }),
    new THREE.TextureLoader().loadAsync(big ? 'planet.webp' : 'planet-small.webp').then(t => { b = 1; tell(); return t })
  ])
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 8
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o => { nodes[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = paint } })
  nodes.planet.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }); nodes.planet.castShadow = false
  if (phone) for (let i = 0; i < N; i++) nodes['scene' + i].castShadow = false // their soft shading is already painted in
  planet.add(nodes.planet)
  for (let i = 0; i < N; i++) planet.add(nodes['S' + i])
  for (const k of ['wBody', 'wLegL', 'wLegR', 'dog', 'cBody', 'cEyes', 'cloud', 'fBurger', 'fDonut', 'fFries', 'fPizza', 'fIce', 'fCake']) nodes[k].removeFromParent()
  makeClouds()
}

// ---------- sky ----------
// one row per stop: top, bottom, light colour, light strength, ambient strength, ink
const DAY = [
  ['#ffb59a', '#ffe7c4', '#fff0dc', 3.0, 1.25], // early, before the first stop
  ['#ffcf9a', '#fff1cf', '#ffedd2', 3.1, 1.3],
  ['#8fd6ff', '#e6f7ff', '#fffaf0', 3.3, 1.35],
  ['#56bdfb', '#c5ecff', '#ffffff', 3.4, 1.4],
  ['#7ccbf3', '#fff0c0', '#fff3d6', 3.3, 1.35],
  ['#ff9e68', '#ffdd98', '#ffd9a8', 3.2, 1.2],
  ['#f2778a', '#ffbe86', '#ffbf9c', 2.8, 1.15],
  ['#20397c', '#6f74b4', '#a9bcff', 1.7, 0.95],
  ['#0e1b46', '#2f4b8f', '#9db4ff', 1.35, 0.8],
  ['#0a1439', '#27447f', '#b4c4ff', 1.6, 0.95]
].map(r => [new THREE.Color(r[0]), new THREE.Color(r[1]), new THREE.Color(r[2]), r[3], r[4]])
export const CLOCK = [390, 420, 510, 750, 900, 1050, 1140, 1260, 1350, 1425]
const tc = [new THREE.Color(), new THREE.Color(), new THREE.Color()]
const sky = document.getElementById('sky'); let lastSky = ''
export const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 48), new THREE.MeshBasicMaterial({ color: '#fff3b8', toneMapped: false, transparent: true }))
export const moonDisc = new THREE.Group()
{
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.7, 48), new THREE.MeshBasicMaterial({ color: '#f5efd8', toneMapped: false })); moonDisc.add(m)
  for (const [x, y, r] of [[-0.6, 0.5, 0.36], [0.5, -0.3, 0.5], [0.45, 0.75, 0.2], [-0.5, -0.7, 0.24]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: '#e0d8bd', toneMapped: false })); c.position.set(x, y, 0.02); moonDisc.add(c) }
}
scene.add(sunDisc, moonDisc)
const stars = (() => {
  const n = 420; const p = new Float32Array(n * 3); const s = new Float32Array(n)
  for (let i = 0; i < n; i++) { p[i * 3] = rand(-75, 75); p[i * 3 + 1] = rand(-22, 62); p[i * 3 + 2] = -62; s[i] = rand(0.5, 1) ** 2 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1))
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, o: { value: 0 }, d: { value: 1 } },
    vertexShader: 'attribute float s;uniform float t,d;varying float a;void main(){a=.55+.45*sin(t*(1.+s*2.)+position.x*9.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=(1.5+s*3.)*d;}',
    fragmentShader: 'uniform float o;varying float a;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.97,.86,smoothstep(.5,.2,r)*a*o);}' })
  const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return o
})()

export const light = { night: 0 }
/** p: -1 hero, 0..7 stops, 8 crowd */
export function setDay (p, t, wide) {
  const q = clamp(p + 1, 0, 9); const i = Math.min(8, Math.floor(q)); const f = smooth(q - i); const A = DAY[i]; const B = DAY[i + 1]
  for (let k = 0; k < 3; k++) tc[k].copy(A[k]).lerp(B[k], f)
  const css = `linear-gradient(#${tc[0].getHexString()}, #${tc[1].getHexString()} 82%)`
  if (css !== lastSky) { sky.style.background = css; lastSky = css }
  sun.color.copy(tc[2]); sun.intensity = lerp(A[3], B[3], f); hemi.intensity = lerp(A[4], B[4], f)
  hemi.color.copy(tc[1]).lerp(new THREE.Color('#ffffff'), 0.55)
  const night = light.night = smooth((p - 5.2) / 1.1)
  const min = lerp(CLOCK[i], CLOCK[i + 1], q - i); const h = (min - 360) / 780 // sunrise 6:00, sunset 19:00
  const a = h * Math.PI
  sunDisc.position.set(-Math.cos(a) * 21 * wide, R - 4 + Math.sin(a) * 12, -40); sunDisc.visible = h < 1.15
  const mh = smooth((p - 5.4) / 2.6); moonDisc.position.set(lerp(24, 13, mh) * wide, R - 6 + mh * 16.5, -38); moonDisc.visible = p > 5.2
  const lx = lerp(-9, 9, clamp(h)); sun.position.set(lerp(lx, 8, night), R + 17, 13); sun.target.position.set(0, R - 2, 0)
  stars.material.uniforms.o.value = night; stars.material.uniforms.t.value = calm ? 0 : t; stars.visible = night > 0.01
  document.documentElement.classList.toggle('dark', p > 5.45)
  return min
}
export function shadowSpan (s) { const c = sun.shadow.camera; if (Math.abs(c.right - s) > 0.1) { c.left = c.bottom = -s; c.right = c.top = s; c.near = 2; c.far = 60; c.updateProjectionMatrix() } }
export function starSize (d) { stars.material.uniforms.d.value = d }

// ---------- clouds ----------
const clouds = []
function makeClouds () {
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(nodes.cloud.geometry, paint); c.scale.setScalar(rand(0.7, 1.35)); c.castShadow = false
    const g = new THREE.Group(); g.add(c); c.position.set(0, R + rand(4.2, 6.6), rand(-11, -5)); g.userData = { a: i / 9 * TAU + rand(0.3), v: rand(0.012, 0.03), s: c.scale.x, k: 0 }; scene.add(g); clouds.push(g)
  }
}
export function moveClouds (dt, angle, t, show) {
  for (const g of clouds) {
    const u = g.userData; u.a += u.v * dt * (calm ? 0 : 1); g.rotation.z = angle * 0.72 - u.a; g.children[0].position.y += Math.sin(t * 0.5 + u.a * 3) * 0.0006
    g.scale.setScalar(Math.max(0.001, show)); g.visible = show > 0.01
  }
}

// ---------- confetti, dust and flowers ----------
const CN = 220; const bits = new THREE.InstancedMesh(new RoundedBoxGeometry(0.16, 0.16, 0.05, 1, 0.02), solid('#fff'), CN)
bits.frustumCulled = false; bits.castShadow = true; scene.add(bits)
const parts = Array.from({ length: CN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, s: 1, g: 9 })); let ci = 0
const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const V = new THREE.Vector3(); const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
for (let i = 0; i < CN; i++) { bits.setMatrixAt(i, ZERO); bits.setColorAt(i, new THREE.Color('#fff')) }
export function burst (at, n = 26, cols = [COL.coral, COL.yellow, COL.blue, COL.pink, COL.white], pow = 5) {
  return // no confetti: this is an information site
  for (let i = 0; i < n; i++) {
    const b = parts[ci]; b.life = rand(0.9, 1.6); b.p.copy(at); const a = rand(TAU); b.v.set(Math.cos(a) * rand(1, pow * 0.6), rand(pow * 0.6, pow * 1.5), Math.sin(a) * rand(1, pow * 0.6)); b.w = rand(-9, 9); b.s = rand(0.7, 1.5); b.g = 11
    bits.setColorAt(ci, new THREE.Color(pick(cols))); ci = (ci + 1) % CN
  }
  bits.instanceColor.needsUpdate = true
}
export function dust (at, n = 14) {
  for (let i = 0; i < n; i++) { const b = parts[ci]; b.life = rand(0.35, 0.7); b.p.copy(at); const a = i / n * TAU; b.v.set(Math.cos(a) * rand(2, 4), rand(0.4, 1.6), Math.sin(a) * rand(2, 4)); b.w = 3; b.s = rand(0.9, 1.7); b.g = 2; bits.setColorAt(ci, new THREE.Color('#fff3da')); ci = (ci + 1) % CN }
  bits.instanceColor.needsUpdate = true
}
export function moveBits (dt) {
  let any = false
  for (let i = 0; i < CN; i++) {
    const b = parts[i]; if (b.life <= 0) continue; any = true
    b.life -= dt; b.v.y -= b.g * dt; b.v.multiplyScalar(1 - dt * 0.9); b.p.addScaledVector(b.v, dt); b.r.x += b.w * dt; b.r.y += b.w * 0.7 * dt
    if (b.life <= 0) bits.setMatrixAt(i, ZERO); else bits.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(b.r), V.setScalar(b.s * clamp(b.life * 4))))
  }
  bits.visible = any; if (any) bits.instanceMatrix.needsUpdate = true
}
// tap the ground and something grows
const FN = 160; const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 6).translate(0, 0.25, 0), solid('#4db061'), FN)
const petalG = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU; const r = 0.15 + 0.075 * Math.cos(a * 5); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 4 }).translate(0, 0.55, 0) })()
const petal = new THREE.InstancedMesh(petalG, solid('#fff'), FN); const eye = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 8).translate(0, 0.55, 0.075), solid(COL.yellow), FN)
const flowers = []
for (const m of [stem, petal, eye]) { m.frustumCulled = false; m.castShadow = true; for (let i = 0; i < FN; i++) m.setMatrixAt(i, ZERO); planet.add(m) }
for (let i = 0; i < FN; i++) petal.setColorAt(i, new THREE.Color('#fff'))
for (const m of [stem, petal, eye]) m.count = 0
let fi = 0; export const planted = () => flowers.length
export function plant (world) {
  const p = planet.worldToLocal(world.clone()); const up = p.clone().normalize(); const i = fi; fi = (fi + 1) % FN
  const f = flowers[i] = { p: up.clone().multiplyScalar(R - 0.02), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(-0.5, 0.5))), s: 0, v: 0, to: rand(0.8, 1.35), i }
  petal.setColorAt(i, new THREE.Color(pick([COL.white, COL.coral, COL.pink, COL.yellow, COL.blue]))); petal.instanceColor.needsUpdate = true; for (const m of [stem, petal, eye]) m.count = flowers.length; return f
}
export function growFlowers (dt) {
  for (const f of flowers) {
    if (f.done) continue
    f.v += (-(f.s - f.to) * 160 - f.v * 11) * Math.min(dt, 0.03); f.s += f.v * Math.min(dt, 0.03)
    if (Math.abs(f.v) < 0.002 && Math.abs(f.s - f.to) < 0.002) f.done = true
    M.compose(f.p, f.q, V.setScalar(Math.max(0, f.s))); for (const m of [stem, petal, eye]) { m.setMatrixAt(f.i, M); m.instanceMatrix.needsUpdate = true }
  }
}
export { RoundedBoxGeometry }
