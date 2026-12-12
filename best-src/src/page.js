// The website itself. The 3D day lives in day.js and is only fetched when someone gets near it.
import { $, $$, clamp, lerp, calm } from './util.js'

const root = document.documentElement
const once = (el, fn, margin = '0px 0px -18% 0px') => { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); fn() } }, { rootMargin: margin }); io.observe(el) }

function header () {
  const nav = $('#nav'); const menu = $('#menu'); const links = $$('a', nav); const secs = links.map(a => $(a.getAttribute('href')))
  const close = () => { nav.classList.remove('open'); menu.setAttribute('aria-expanded', false); menu.textContent = 'Menu' }
  menu.addEventListener('click', () => { const on = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', on); menu.textContent = on ? 'Close' : 'Menu' })
  links.forEach(a => a.addEventListener('click', close)); addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { close(); menu.focus() } })
  const mark = () => { let k = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.4) k = i }); if (innerHeight + scrollY >= document.body.scrollHeight - 4) k = secs.length - 1; links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')) }
  addEventListener('scroll', mark, { passive: true }); mark()
}

// ---------- one hundred people ----------
const HAIR = ['M29 34c-2-18 8-28 21-28s23 10 21 28c-4-10-10-14-21-14s-17 4-21 14z', 'M27 65c-5-40 1-59 23-59s28 19 23 59c-3 3-8 3-11 0 6-9 8-20 6-32-12 1-24-2-31-9-5 12-6 28 1 41-3 3-8 3-11 0z', 'M30 32c0-14 8-22 20-22s20 8 20 22c-6-8-12-10-20-10s-14 2-20 10zM50 13a10 10 0 1 1 .1 0z', '', 'M26 66c-3-40 3-58 24-58s27 18 24 58c-8 8-40 8-48 0z', 'M27 36c-4-20 8-33 23-33s27 13 23 33c-3-4-5-10-8-14-10 2-20 2-30 0-3 4-5 10-8 14z']
function crowd () {
  const box = $('#crowd'); const num = $('#crowdNum'); const msg = $('#crowdMsg'); const btns = $$('.count .seg button')
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const order = Array.from({ length: 100 }, (_, i) => i); for (let i = 99; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const who = Array.from({ length: 100 }, (_, i) => ({ rank: order[i], hair: Math.floor(rnd() * HAIR.length), tone: Math.floor(rnd() * 3), w: lerp(0.92, 1.22, rnd()), h: lerp(-8, 10, rnd()), y: 0, to: 0 }))
  let cols = 0; let els = []; let n = 14; let W; let rowH; let shown = 14
  const paint = () => els.forEach((g, i) => { g.style.setProperty('--w', calm ? '0ms' : who[i].rank * 9 + 'ms'); g.classList.toggle('on', who[i].rank < n) })
  const build = () => {
    const c = innerWidth < 600 ? 10 : innerWidth < 1000 ? 20 : 25; if (c === cols) return; cols = c
    const rows = 100 / c; const step = 100; rowH = c === 10 ? 78 : 74; W = c * step; const H = rows * rowH + 62
    let s = `<svg viewBox="0 0 ${W} ${H}">`
    who.forEach((p, i) => { const r = Math.floor(i / c); p.x = (i % c) * step + (r % 2 ? 25 : -25) + step * 0.5; p.r = r; p.cy = r * rowH + 60 + p.h; const face = `<ellipse class="b" cx="50" cy="36" rx="19" ry="23"/>`; const hair = HAIR[p.hair] ? `<path class="c" d="${HAIR[p.hair]}"/>` : ''
      s += `<g class="p t${p.tone}" data-i="${i}"><g transform="translate(${p.x} ${r * rowH + 18 + p.h}) scale(1.06)"><g transform="translate(-50 0)">${p.hair === 4 ? hair : ''}<path class="a" d="M${50 - 48 * p.w} 190C${50 - 48 * p.w} 96 ${50 - 30 * p.w} 72 50 72S${50 + 48 * p.w} 96 ${50 + 48 * p.w} 190z"/><path class="b" d="M42 50h16v22c0 10-16 10-16 0z"/>${face}${p.hair === 4 ? '' : hair}</g></g></g>` })
    box.innerHTML = s + '</svg>'; els = $$('.p', box); $('svg', box).style.marginBottom = '-1px'; paint()
  }
  build(); addEventListener('resize', build)
  btns.forEach(b => b.addEventListener('click', () => {
    btns.forEach(x => x.setAttribute('aria-pressed', x === b)); n = +b.dataset.n; msg.textContent = b.dataset.text; paint(); kick = 1
    const from = shown; const t0 = performance.now(); (function f (t) { const k = calm ? 1 : clamp((t - t0) / 700); shown = Math.round(lerp(from, n, 1 - (1 - k) ** 3)); num.textContent = shown; if (k < 1) requestAnimationFrame(f) })(t0)
  }))
  if (calm) return
  // people near the pointer stand up a little taller
  let mx = -1e4; let my = 0; let run = false; let kick = 0
  const tick = () => { let busy = false; els.forEach((g, i) => { const p = who[i]; const d = Math.hypot(p.x - mx, (p.cy - my) * 1.2); p.to = -26 * Math.max(0, 1 - d / 230) ** 1.5; p.y += (p.to - p.y) * 0.14; if (Math.abs(p.to - p.y) > 0.05) busy = true; g.setAttribute('transform', `translate(0 ${p.y.toFixed(2)})`) }); run = busy; if (busy) requestAnimationFrame(tick) }
  const go = () => { if (!run) { run = true; requestAnimationFrame(tick) } }
  box.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = box.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * W; my = (e.clientY - r.top) / r.width * W; go() }); box.addEventListener('pointerleave', () => { mx = -1e4; go() }); void kick
}

// ---------- trend ----------
const YEARS = [[1999.5, '1999–2000', 30.5, 13.9], [2015.5, '2015–2016', 39.6, 18.5], [2017.5, '2017–2018', 42.4, 19.3], [2022.5, '2021–2023', 40.3, 21.1]]
function trend () {
  const box = $('.plot'); let w0 = 0
  const draw = () => {
    const w = box.clientWidth; if (!w || w === w0) return; w0 = w
    const small = w < 520; const h = small ? 320 : 400; const L = 40; const Rr = small ? 92 : 128; const T = 14; const B = 34
    const x = v => L + (v - 1999.5) / 23 * (w - L - Rr); const y = v => T + (50 - v) / 50 * (h - T - B)
    const line = k => YEARS.map((d, i) => (i ? 'L' : 'M') + x(d[0]).toFixed(1) + ' ' + y(d[k]).toFixed(1)).join('')
    const S = [[2, '#e8503f', 'Adults'], [3, '#2f6fde', 'Children']]
    let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Line chart. Adults rose from 30.5 percent in 1999 to 2000 to 42.4 percent in 2017 to 2018, then 40.3 percent in 2021 to 2023. Children and teens rose from 13.9 to 21.1 percent.">`
    for (const g of [0, 10, 20, 30, 40, 50]) s += `<line class="grid" x1="${L}" x2="${w - Rr + 10}" y1="${y(g)}" y2="${y(g)}"/><text class="axis" x="${L - 10}" y="${y(g) + 5}" text-anchor="end">${g}${g === 50 ? '%' : ''}</text>`
    for (const g of [2000, 2005, 2010, 2015, 2020]) if (!small || g % 10 === 0 || g === 2005 || g === 2015) s += `<text class="axis" x="${x(g)}" y="${h - 8}" text-anchor="middle">${g}</text>`
    s += `<line class="cross" y1="${T}" y2="${h - B}"/>`
    for (const [k, c, name] of S) { s += `<path class="ln" pathLength="1" d="${line(k)}" stroke="${c}"/>`; YEARS.forEach((d, i) => { s += `<circle class="dot" style="--i:${i}" cx="${x(d[0])}" cy="${y(d[k])}" r="6" fill="${c}"/>` }); const e = YEARS[3]; s += `<text class="lab val" x="${x(e[0]) + 16}" y="${y(e[k]) + 2}">${e[k]}%</text><text class="lab" x="${x(e[0]) + 16}" y="${y(e[k]) + 21}">${name}</text>` }
    box.innerHTML = s + '</svg><div class="tip"></div>'; const tip = $('.tip', box); const cross = $('.cross', box)
    const show = e => { const r = box.getBoundingClientRect(); const px = e.clientX - r.left; const d = YEARS.reduce((a, b) => Math.abs(x(b[0]) - px) < Math.abs(x(a[0]) - px) ? b : a); const X = x(d[0]); cross.setAttribute('x1', X); cross.setAttribute('x2', X); cross.style.opacity = 1; tip.innerHTML = `<b>${d[1]}</b><i style="background:#ff7a66"></i>Adults ${d[2]}%<br><i style="background:#7fabf5"></i>Children ${d[3]}%`; tip.style.opacity = 1; const tw = tip.offsetWidth; tip.style.transform = `translate(${X + 16 + tw > w ? X - tw - 16 : X + 16}px, ${h * 0.5}px)` }
    const hide = () => { tip.style.opacity = 0; cross.style.opacity = 0 }; box.onpointermove = show; box.onpointerdown = show; box.onpointerleave = hide
  }
  draw(); addEventListener('resize', draw); once(box, () => box.classList.add('in'))
}

// ---------- body ----------
function effects () {
  const items = $$('#effects > div'); const organs = $$('#body [data-o]')
  const pick = key => {
    items.forEach(d => { const b = $('button', d); const on = b.dataset.e === key; const p = $('p', d); if (on) { p.style.height = 'auto'; const h = p.scrollHeight; p.style.height = ''; d.style.setProperty('--h', h + 'px') } d.classList.toggle('open', on); b.setAttribute('aria-expanded', on) })
    organs.forEach(o => { const on = o.dataset.o.split(' ').includes(key); o.classList.toggle('on', on); o.classList.toggle('off', !on && !!key) })
  }
  items.forEach(d => $('button', d).addEventListener('click', e => pick(d.classList.contains('open') ? '' : e.currentTarget.dataset.e))); organs.forEach(o => o.addEventListener('click', () => pick(o.dataset.o.split(' ')[0])))
  pick('sugar'); addEventListener('resize', () => { const d = $('#effects .open'); if (d) pick($('button', d).dataset.e) }); document.fonts.ready.then(() => pick('sugar'))
}

// ---------- the day ----------
function day () {
  const tabs = $$('#tabs button'); const panels = $$('.panels > div'); const prev = $('#prev'); const next = $('#next'); let at = 0; let scene
  const go = (i, focus) => { at = i; tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1 }); panels.forEach((p, k) => p.classList.toggle('show', k === i)); prev.disabled = i === 0; next.disabled = i === 6; const box = $('#tabs'); if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: tabs[i].offsetLeft - box.clientWidth / 2 + tabs[i].offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' }); if (focus) tabs[i].focus({ preventScroll: true }); scene?.go(i) }
  tabs.forEach((t, i) => { t.addEventListener('click', () => go(i)); t.addEventListener('keydown', e => { const k = { ArrowRight: (at + 1) % 7, ArrowLeft: (at + 6) % 7, Home: 0, End: 6 }[e.key]; if (k !== undefined) { e.preventDefault(); go(k, true) } }) })
  prev.addEventListener('click', () => go(Math.max(0, at - 1))); next.addEventListener('click', () => go(Math.min(6, at + 1))); go(0)
  once($('#day'), async () => { try { scene = await (await import('./day.js')).start($('#frame')); scene.go(at); window.scene = /[?&]debug/.test(location.search) ? scene : undefined } catch (e) { console.warn('The 3D view is not available, so the picture stays.', e) } }, '900px 0px')
}

// ---------- tools ----------
function five () {
  const w = $('#weight'); $('#blocks').innerHTML = '<i></i>'.repeat(20)
  const set = () => { const v = +w.value; w.style.setProperty('--f', (v - 120) / 280 * 100 + '%'); $('#weightOut').textContent = `${v} pounds (${Math.round(v * 0.4536)} kg)`; const f = v * 0.05; $('#five').textContent = `${+f.toFixed(1)} pounds` }; w.addEventListener('input', set); set()
}
function asks () {
  const b = $('#copyList'); const boxes = $$('#asks input'); const set = () => { b.disabled = !boxes.some(x => x.checked) }; boxes.forEach(x => x.addEventListener('change', set)); set()
  b.addEventListener('click', async () => { const text = 'Questions for my doctor\n' + boxes.filter(x => x.checked).map(x => '- ' + x.parentNode.textContent.trim()).join('\n'); try { await navigator.clipboard.writeText(text); b.textContent = 'Copied' } catch { b.textContent = 'Couldn’t copy' } setTimeout(() => { b.textContent = 'Copy my list' }, 2200) })
}
function number () {
  const f = $('#calc'); const pin = $('#pin'); const out = $('#bmiOut'); let metric = false; const val = id => parseFloat($(id).value)
  const calc = () => {
    const kg = metric ? val('#kg') : val('#lb') * 0.45359237; const m = metric ? val('#cm') / 100 : (val('#ft') * 12 + (val('#inch') || 0)) * 0.0254; const b = kg / (m * m)
    if (!isFinite(b) || b < 8 || b > 100 || m < 0.9) { pin.style.opacity = 0; out.textContent = 'Enter a height and weight to see the range it falls in.'; return }
    pin.style.opacity = 1; pin.style.left = clamp((b - 15) / 30) * 100 + '%'; $('b', pin).textContent = b.toFixed(1); const r = Math.round(b * 10) / 10; const k = r < 18.5 ? 'underweight' : r < 25 ? 'healthy weight' : r < 30 ? 'overweight' : 'obesity'
    out.innerHTML = `A BMI of <b>${b.toFixed(1)}</b> falls in the <b>${k}</b> range. ${r < 18.5 || r >= 30 ? 'It’s worth talking to a doctor, who can look at the whole picture.' : r >= 25 ? 'On its own that doesn’t say much. Waist size, blood pressure and family history fill in the rest.' : 'It’s one clue about your health, not the whole answer.'}`
  }
  f.addEventListener('input', calc); f.addEventListener('submit', e => e.preventDefault())
  $$('[name=units]').forEach(r => r.addEventListener('change', () => { metric = $('#metric').checked; $('#us').hidden = metric; $('#si').hidden = !metric; if (metric) { $('#kg').value = Math.round(val('#lb') * 0.4536) || ''; $('#cm').value = Math.round((val('#ft') * 12 + (val('#inch') || 0)) * 2.54) || '' } else { const i = Math.round(val('#cm') / 2.54); $('#lb').value = Math.round(val('#kg') / 0.4536) || ''; $('#ft').value = Math.floor(i / 12) || ''; $('#inch').value = i ? i % 12 : '' } calc() })); calc()
}

// ---------- myths ----------
const WHO = 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight'; const NID = 'https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/'
const CARDS = [
  ['Obesity comes down to willpower.', false, 'The World Health Organization calls it a chronic disease, shaped by biology, surroundings and daily life.', WHO, 'WHO'],
  ['A bad night’s sleep can make you hungrier the next day.', true, 'Too little sleep is linked to more hunger, more calories and a stronger pull toward less healthy food.', NID + 'factors-affecting-weight-health', 'NIDDK'],
  ['BMI tells you how much body fat you have.', false, 'It only compares weight with height. It can’t tell muscle from fat or show where fat is stored.', 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html', 'CDC'],
  ['Some medicines can cause weight gain.', true, 'Certain antidepressants, steroids and beta blockers can. Never stop one without asking your doctor.', NID + 'factors-affecting-weight-health', 'NIDDK'],
  ['Losing weight only helps once your BMI is “healthy.”', false, 'For people at risk of type 2 diabetes, losing 5% to 7% may prevent or delay it.', NID + 'health-risks', 'NIDDK'],
  ['About 1 in 5 U.S. children and teens has obesity.', true, 'It was 21.1% in the latest survey, the highest so far.', 'https://www.cdc.gov/nchs/data/hestat/hestat112.htm', 'CDC']
]
function myths () {
  const deck = $('#deck'); const yes = $('#isTrue'); const no = $('#notQuite'); const note = $('#deckNote'); let i = 0; let score = 0
  const els = CARDS.map(([q, a, why, url, src], k) => { const el = document.createElement('div'); el.className = 'card'; el.innerHTML = `<div class="face"><p></p><small>${k + 1} of ${CARDS.length}</small></div><div class="face back"><b>${a ? 'True' : 'False'}</b><p></p><a href="${url}">Source: ${src}</a></div>`; $('.face p', el).textContent = q; $('.back p', el).textContent = why; return el })
  const stack = () => els.forEach((el, k) => { const d = k - i; el.style.setProperty('--d', Math.max(0, Math.min(d, 2))); el.style.zIndex = 20 - k; el.classList.toggle('gone', d < 0 || d > 2); el.inert = d !== 0; const f = el.classList.contains('flip'); $('.back', el).inert = !f; $('.face', el).setAttribute('aria-hidden', f) })
  const reset = () => { yes.hidden = false; no.textContent = 'False'; note.textContent = '' }
  const next = () => { els[i].style.setProperty('--x', 110); i++; reset(); if (i >= CARDS.length) { yes.hidden = true; no.textContent = 'Try again'; $('#deckEnd').innerHTML = `<b>${score} of ${CARDS.length}</b><p>${score > 4 ? 'You know this subject well.' : 'These myths are everywhere. Now you can spot them.'}</p>` } stack() }
  const answer = said => { const el = els[i]; const right = said === CARDS[i][1]; if (right) score++; el.classList.add('flip'); el.style.setProperty('--x', 0); stack(); note.textContent = right ? 'That’s right.' : 'Many people think so.'; yes.hidden = true; no.textContent = i === CARDS.length - 1 ? 'See my score' : 'Next'; no.focus({ preventScroll: true }) }
  yes.onclick = () => answer(true)
  no.onclick = () => { if (i >= CARDS.length) { i = 0; score = 0; els.forEach(e => { e.classList.remove('flip'); e.style.setProperty('--x', 0) }); $('#deckEnd').innerHTML = ''; reset(); stack() } else if (els[i].classList.contains('flip')) next(); else answer(false) }
  $('#cards').append(...els); stack()
}

header(); crowd(); trend(); effects(); day(); five(); asks(); number(); myths()
$$('.head, .two > *, .options > div, .refs').forEach(e => { if (e.closest('#deck')) return; e.classList.add('rise'); once(e, () => e.classList.add('in'), '0px 0px -10% 0px') })
void root
