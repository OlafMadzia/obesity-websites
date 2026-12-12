// Everything after the walk: the guessing game, the number line, the question list and the postcard.
import { $, $$, clamp, calm } from './util.js'
import { sound } from './sound.js'

const WHO = 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight'
const RISK = 'https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/health-risks'
const FACT = 'https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/factors-affecting-weight-health'
const CARDS = [
  ['Obesity comes down to willpower.', false, 'The World Health Organization calls it a chronic disease, shaped by biology, surroundings and daily life.', WHO, 'WHO'],
  ['A bad night’s sleep can make you hungrier the next day.', true, 'Too little sleep is linked to more hunger, more calories and stronger pull toward less healthy food.', FACT, 'NIDDK'],
  ['BMI tells you how much body fat you have.', false, 'It only compares weight with height. It can’t tell muscle from fat or show where fat is stored.', 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html', 'CDC'],
  ['Some medicines can cause weight gain.', true, 'Certain antidepressants, steroids, insulin and beta blockers can. Never stop one without asking your doctor.', FACT, 'NIDDK'],
  ['Losing weight only helps once you reach a “healthy” BMI.', false, 'For people at risk of type 2 diabetes, losing 5% to 7% may prevent or delay it.', RISK, 'NIDDK'],
  ['About 1 in 5 children and teens in the U.S. has obesity.', true, 'It was 21.1% in the latest survey, the highest so far.', 'https://www.cdc.gov/nchs/data/hestat/hestat112.htm', 'CDC']
]

function game () {
  const deck = $('#deck'); const yes = $('#isTrue'); const no = $('#notQuite'); const note = $('#deckNote'); let i = 0; let score = 0; let busy = false
  const els = CARDS.map(([q, a, why, url, src], k) => {
    const el = document.createElement('div'); el.className = 'card'; el.innerHTML = `<div class="face"><p></p><small>${k + 1} of ${CARDS.length}</small></div><div class="face back"><b>${a ? 'True' : 'Not quite'}</b><p></p><a target="_blank" rel="noopener" href="${url}">Source: ${src}</a></div>`
    $('.face p', el).textContent = q; $('.back p', el).textContent = why; return el
  })
  const stack = () => els.forEach((el, k) => { const d = k - i; el.style.setProperty('--d', Math.max(0, Math.min(d, 3))); el.style.zIndex = 20 - k; el.classList.toggle('gone', d < 0); el.inert = d !== 0; $('.back', el).inert = !el.classList.contains('flip'); $('.face', el).setAttribute('aria-hidden', el.classList.contains('flip')) })
  const answer = said => {
    if (busy || i >= CARDS.length) return
    const el = els[i]; if (el.classList.contains('flip')) return next()
    const right = said === CARDS[i][1]; if (right) score++
    el.classList.add('flip'); el.style.setProperty('--x', 0); stack(); note.textContent = right ? ['Yes!', 'Exactly.', 'You knew that one.'][i % 3] : 'Plenty of people think so.'; right ? sound.win() : sound.no()
    yes.hidden = true; no.textContent = i === CARDS.length - 1 ? 'See how I did' : 'Next card'; no.focus({ preventScroll: true })
  }
  const next = () => {
    els[i].style.setProperty('--x', i % 2 ? -130 : 130); i++; sound.pop(); yes.hidden = false; no.textContent = 'Not quite'; note.textContent = ''
    if (i >= CARDS.length) { yes.hidden = true; no.textContent = 'Play again'; $('#deckEnd').innerHTML = `<b>${score} of ${CARDS.length}</b><p>${score > 4 ? 'You could run this tour.' : score > 2 ? 'Better than most headlines.' : 'These myths are everywhere. Now you can spot them.'}</p>` } stack()
  }
  yes.onclick = () => answer(true)
  no.onclick = () => { if (i >= CARDS.length) { i = 0; score = 0; els.forEach(e => { e.classList.remove('flip'); e.style.setProperty('--x', 0) }); yes.hidden = false; no.textContent = 'Not quite'; stack(); sound.boing() } else if (els[i].classList.contains('flip')) next(); else answer(false) }
  // drag right for true, left for not quite
  let s = null
  deck.addEventListener('pointerdown', e => { if (i >= CARDS.length || els[i].classList.contains('flip') || e.target.closest('a')) return; s = e.clientX; els[i].classList.add('drag'); deck.setPointerCapture(e.pointerId) })
  deck.addEventListener('pointermove', e => { if (s === null) return; const x = (e.clientX - s) / deck.offsetWidth * 100; els[i].style.setProperty('--x', x); yes.classList.toggle('hot', x > 22); no.classList.toggle('hot', x < -22) })
  const end = e => { if (s === null) return; const x = (e.clientX - s) / deck.offsetWidth * 100; s = null; els[i].classList.remove('drag'); yes.classList.remove('hot'); no.classList.remove('hot'); if (Math.abs(x) > 22 && e.type === 'pointerup') answer(x > 0); else els[i].style.setProperty('--x', 0) }
  deck.addEventListener('pointerup', end); deck.addEventListener('pointercancel', end)
  const box = $('#cards'); box.append(...els); stack(); void busy
}

function number () {
  const f = $('#bmi'); const pin = $('#pin'); const out = $('#bmiOut'); let metric = false
  const val = id => parseFloat($(id).value)
  const calc = () => {
    const kg = metric ? val('#kg') : val('#lb') * 0.45359237; const m = metric ? val('#cm') / 100 : (val('#ft') * 12 + (val('#inch') || 0)) * 0.0254
    const b = kg / (m * m); if (!isFinite(b) || b < 8 || b > 100 || m < 0.9) { pin.style.opacity = 0; out.innerHTML = 'Type a height and weight to see where it lands. Or don’t, that’s fine too.'; return }
    pin.style.opacity = 1; pin.style.left = clamp((b - 15) / 30) * 100 + '%'; $('b', pin).textContent = b.toFixed(1)
    const k = b < 18.5 ? 'underweight' : b < 25 ? 'healthy weight' : b < 30 ? 'overweight' : 'obesity'
    out.innerHTML = `A BMI of <b>${b.toFixed(1)}</b> falls in the <b>${k}</b> range. ${b < 18.5 || b >= 30 ? 'It’s worth a chat with a doctor, who can look at the whole picture.' : b >= 25 ? 'On its own that doesn’t say much. Waist size, blood pressure and family history fill in the rest.' : 'It’s one clue about your health, not a grade.'}`
  }
  f.addEventListener('input', () => { calc(); sound.tick() }); f.addEventListener('submit', e => e.preventDefault())
  $$('[name=units]').forEach(r => r.addEventListener('change', () => { metric = $('#metric').checked; $('#us').hidden = metric; $('#si').hidden = !metric; if (metric) { $('#kg').value = Math.round(val('#lb') * 0.4536) || ''; $('#cm').value = Math.round((val('#ft') * 12 + (val('#inch') || 0)) * 2.54) || '' } else { const i = Math.round(val('#cm') / 2.54); $('#lb').value = Math.round(val('#kg') / 0.4536) || ''; $('#ft').value = Math.floor(i / 12) || ''; $('#inch').value = i % 12 || 0 } calc() }))
  calc()
}

function questions () {
  const list = $('#mine'); const copy = $('#copyList'); const picks = new Set()
  const draw = () => { list.innerHTML = ''; for (const q of picks) { const li = document.createElement('li'); li.textContent = q; list.append(li) } $('#empty').hidden = picks.size > 0; copy.disabled = !picks.size }
  $$('#asks button').forEach(b => b.addEventListener('click', () => { const q = b.textContent.trim(); const on = !picks.has(q); on ? picks.add(q) : picks.delete(q); b.setAttribute('aria-pressed', on); on ? sound.pop(1 + picks.size * 0.1) : sound.pop(0.7); draw() }))
  copy.addEventListener('click', async () => { const text = 'Questions for my doctor\n' + [...picks].map(q => '- ' + q).join('\n'); try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied' } catch { copy.textContent = 'Select the list to copy it'; getSelection().selectAllChildren(list) } sound.win(); setTimeout(() => { copy.textContent = 'Copy my list' }, 2200) }); draw()
}

function postcard (app) {
  const cv = $('#postcard'); const g = cv.getContext('2d'); const name = $('#who'); let shot = null; let step = $('#steps button[aria-pressed=true]').dataset.step
  const W = cv.width; const H = cv.height
  const wrap = (text, x, y, w, lh) => { let line = ''; for (const word of text.split(' ')) { if (g.measureText(line + word).width > w && line) { g.fillText(line.trim(), x, y); y += lh; line = '' } line += word + ' ' } g.fillText(line.trim(), x, y); return y }
  const draw = () => {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#7fd0ff'); s.addColorStop(1, '#e9f8ff'); g.fillStyle = s; g.fillRect(0, 0, W, H)
    if (shot) g.drawImage(shot, 0, 0, W, H)
    g.fillStyle = '#26346e'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = '800 92px Grandstander, sans-serif'; g.fillText('Greetings from', 64, 132); g.fillText('a very small planet', 64, 222)
    g.font = '600 40px Figtree, sans-serif'; const who = name.value.trim(); const text = `${who ? who + ' is going to' : 'Today I’m going to'} ${step}.`; g.font = '700 38px Figtree, sans-serif'
    const w = Math.min(W - 128, g.measureText(text).width + 64); g.fillStyle = '#fffaf1'; g.beginPath(); g.roundRect(64, H - 138, w, 82, 41); g.fill(); g.fillStyle = '#26346e'; wrap(text, 96, H - 84, W - 190, 44)
    g.strokeStyle = '#fffaf1'; g.lineWidth = 28; g.strokeRect(14, 14, W - 28, H - 28)
  }
  const snap = () => { if (app.ready) shot = app.photo(W, H); draw() }
  $$('#steps button').forEach(b => b.addEventListener('click', () => { $$('#steps button').forEach(x => x.setAttribute('aria-pressed', x === b)); step = b.dataset.step; draw(); sound.pop() })); name.addEventListener('input', draw)
  $('#save').addEventListener('click', () => { snap(); cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'postcard-from-a-small-planet.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }); sound.win() })
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) document.fonts.ready.then(snap) }, { rootMargin: '300px' }).observe(cv)
  document.fonts.ready.then(draw)
}

// the little crowd that sits on each hill, watching the pointer
function peeps () {
  const all = $$('.peep'); const seen = new Set()
  for (const b of all) {
    const k = +b.dataset.tall; const y = v => (v * k).toFixed(1); const top = 112 * k; const ey = 42 * k
    b.innerHTML = `<svg viewBox="0 -28 100 ${top + 28}" aria-hidden="true"><path d="M50 -2q2-12 10-16" fill="none" stroke="#4db061" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="67" cy="-20" rx="10" ry="5" fill="#86cc4f" transform="rotate(-18 67 -20)"/><ellipse cx="50" cy="-19" rx="8" ry="4.5" fill="#86cc4f" transform="rotate(28 50 -19)"/><path d="M50 -3C76 -3 94 ${y(40)} 94 ${y(76)}C94 ${y(100)} 78 ${top} 50 ${top}C22 ${top} 6 ${y(100)} 6 ${y(76)}C6 ${y(40)} 24 -3 50 -3z" fill="${b.dataset.c}"/><g class="eyes"><ellipse cx="36" cy="${ey}" rx="5.5" ry="7" fill="#2b2d42"/><ellipse cx="64" cy="${ey}" rx="5.5" ry="7" fill="#2b2d42"/><circle cx="38" cy="${ey - 3}" r="1.9" fill="#fff"/><circle cx="66" cy="${ey - 3}" r="1.9" fill="#fff"/></g><path d="M43 ${y(54)}q7 6 14 0" fill="none" stroke="#2b2d42" stroke-width="3" stroke-linecap="round"/><ellipse cx="25" cy="${y(54)}" rx="6" ry="4" fill="#ff6f5f" opacity=".5"/><ellipse cx="75" cy="${y(54)}" rx="6" ry="4" fill="#ff6f5f" opacity=".5"/></svg>`
    b.addEventListener('click', () => { b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); sound.boing() })
    b.addEventListener('animationend', () => b.classList.remove('hop'))
  }
  if (calm) return
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.add(e.target); setTimeout(() => e.target.classList.add('hop'), 250 + Math.random() * 500) } else seen.delete(e.target) }))
  all.forEach(b => io.observe(b))
  addEventListener('pointermove', e => {
    for (const b of seen) {
      const r = b.getBoundingClientRect(); const dx = e.clientX - r.left - r.width / 2; const dy = e.clientY - r.top - r.height / 2
      const l = Math.hypot(dx, dy) || 1; const m = Math.min(1, l / 160) * 6
      $('.eyes', b).style.transform = `translate(${dx / l * m}px, ${dy / l * m}px)`
    }
  }, { passive: true })
}

export function page (app) {
  peeps()
  game(); number(); questions(); postcard(app)
  if (!calm) { const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('in', e.isIntersecting || e.boundingClientRect.top < 0)), { rootMargin: '0px 0px -12% 0px' }); $$('.rise').forEach(e => io.observe(e)) } else $$('.rise').forEach(e => e.classList.add('in'))
}
