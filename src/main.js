import './styles.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CAPS, LINKS, SWITCHES, comma, rub } from './config.js'
import { createStage } from './scene/stage.js'
import { createSound } from './sound.js'
import { DEMO_WORD, DETAILS, MOBILE, SECTIONS, T, createStory, state as S } from './story.js'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })
gsap.ticker.lagSmoothing(500, 33)

const $ = (s) => document.querySelector(s)
const $$ = (s) => [...document.querySelectorAll(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = gsap.utils.clamp(0, 1)
const root = document.documentElement
const SCREENS = 0.46 // сколько высот окна занимает единица времени истории
const sound = createSound()
let stage
let time = 0 // текущее время истории
let now = 0
let awake = 30 // сколько кадров ещё рисовать
const wake = (n = 3) => { awake = Math.max(awake, n) }

// ---------- разметка, которую удобнее собрать из данных ----------
$$('[data-link]').forEach((a) => { a.href = LINKS[a.dataset.link] })
$$('[data-split]').forEach((el) => { el.innerHTML = [...el.textContent].map((c) => `<i>${c}</i>`).join('') })
$('.price').innerHTML = [...rub(12900).replace(/\s/g, ' ')].map((c) => `<span aria-hidden="true">${c}</span>`).join('')
const LABEL_Y = [335, 430, 530, 650]
const LINE_W = [100, 86, 62, 50]
$$('.labels li').forEach((li, i) => { li.style.top = `calc(${LABEL_Y[i]} * var(--u))`; li.querySelector('i').style.width = `calc(${LINE_W[i]} * var(--u))` })
$('[data-picker]').innerHTML = Object.entries(SWITCHES).map(([id, s]) => `<button class="pick" type="button" data-id="${id}" style="--c:${s.color}"><span class="pick__name">${s.name}</span><span class="pick__spec">${s.type}, ${s.force} гс, ход ${comma(s.travel)} мм, звук ${s.loud}</span><span class="pick__bar" style="--mm:${s.travel}"><i></i><b style="right:${(s.act / s.travel) * 100}%"></b></span></button>`).join('')
$('[data-caps]').innerHTML = Object.entries(CAPS).map(([id, c]) => `<button class="cap" type="button" data-id="${id}">${c.name}</button>`).join('')

// ---------- шкала и переходы по разделам ----------
const gauge = $('.gauge')
SECTIONS.forEach((s) => {
  const a = document.createElement('a')
  a.href = `#${s.id}`
  a.innerHTML = `<span>${s.label}</span>`
  a.setAttribute('aria-label', s.label)
  a.style.top = `${(s.rest / T.end) * 100}%`
  gauge.append(a)
})
const max = () => document.documentElement.scrollHeight - innerHeight
const scrollFor = (t) => (t / T.end) * max()
function travel(id) {
  const s = SECTIONS.find((x) => x.id === id)
  const y = scrollFor(id === 'hero' ? 0 : s.rest)
  if (calm) { scrollTo(0, y); return }
  const p = { y: scrollY }
  gsap.to(p, { y, duration: Math.min(3.2, 0.7 + Math.abs(y - scrollY) / innerHeight / 4), ease: 'power2.inOut', overwrite: true, onUpdate: () => scrollTo(0, p.y) })
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  travel(a.getAttribute('href').slice(1))
})
// мышиный фокус не должен перехватывать пробел и Enter во время печати
document.addEventListener('click', (e) => { if (e.detail > 0) e.target.closest('button, a')?.blur() })

// ---------- звук ----------
$('[data-sound]').addEventListener('click', () => sound.toggle())
$('[data-sound-hint]').addEventListener('click', () => { sound.toggle(true); sound.press(current().kind) })
sound.onChange((on) => {
  $('[data-sound]').setAttribute('aria-pressed', on)
  $('[data-sound-text]').textContent = on ? 'Звук включён' : 'Звук выключен'
  $('[data-sound-hint]').hidden = on
})
const pan = (k) => (k ? k.origin.x / 22 : 0)
const loudness = (code) => (['Space', 'Enter', 'ShiftLeft', 'ShiftRight', 'Backspace'].includes(code) ? 1.35 : 1)

// ---------- выбор свитча ----------
let switchId = 'lime-linear'
const current = () => SWITCHES[switchId]
const demo = { v: 0 }
function setSwitch(id, play = true) {
  switchId = id
  const s = current()
  stage?.board.setSwitch(s.kind, s.color)
  $$('.pick').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id))
  $('[data-current-switch]').textContent = s.name
  $('[data-live]').textContent = play ? `${s.name}: ${s.about}` : ''
  if (play) {
    // одно полное нажатие, чтобы сравнить ход и звук
    gsap.killTweensOf(demo)
    demo.v = 0
    gsap.timeline({ onUpdate: wake }).to(demo, { v: 1, duration: 0.42, ease: 'power1.inOut' }).to(demo, { v: 0, duration: 0.34, ease: 'power2.out' }, '+=0.12')
  }
  wake()
}
$$('.pick').forEach((b) => b.addEventListener('click', () => setSwitch(b.dataset.id)))

// Характер хода: у тактильного и кликающего перед срабатыванием упор, потом провал
function feel(kind, u, act) {
  if (kind === 'linear') return u
  const a = act * 0.72
  if (u < a) return u
  if (u < act + 0.1) return a + (u - a) * 0.22
  const from = a + (act + 0.1 - a) * 0.22
  const w = clamp((u - act - 0.1) / 0.07)
  const line = act + 0.1 + (u - act - 0.1)
  return from + (line - from) * w
}
let wasDown = false
const mm = $('[data-mm]')
const stateText = $('[data-state]')
function updateSwitch() {
  const s = current()
  const u = Math.max(S.raw, demo.v)
  const v = feel(s.kind, u, s.act / s.travel)
  S.stroke = (v * s.travel) / 4
  const travelled = v * s.travel
  mm.textContent = comma(travelled)
  const down = travelled >= s.act - 0.001
  if (down !== wasDown) {
    wasDown = down
    if (section()?.id === 'switch') { if (down) sound.press(s.kind, 1, 0, 1.15); else sound.release(s.kind, 0.7) }
  }
  const text = travelled < 0.05 ? 'Листайте: скролл давит на шток' : down ? (travelled > s.travel - 0.06 ? `Полный ход ${comma(s.travel)} мм, усилие ${s.force} гс` : `Сработал на ${comma(s.act)} мм`) : s.about
  if (stateText.textContent !== text) stateText.textContent = text
  $$('.pick').forEach((b) => { b.querySelector('.pick__bar i').style.transform = `scaleX(${b.dataset.id === switchId ? v : 0})` })
}

// ---------- печать ----------
const typedBox = $('[data-typed]')
let typed = null // null: на экране слово из истории
let lang = 'ru'
let shown = ''
const RU = { KeyQ: 'й', KeyW: 'ц', KeyE: 'у', KeyR: 'к', KeyT: 'е', KeyY: 'н', KeyU: 'г', KeyI: 'ш', KeyO: 'щ', KeyP: 'з', BracketLeft: 'х', BracketRight: 'ъ', KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyF: 'а', KeyG: 'п', KeyH: 'р', KeyJ: 'о', KeyK: 'л', KeyL: 'д', Semicolon: 'ж', Quote: 'э', KeyZ: 'я', KeyX: 'ч', KeyC: 'с', KeyV: 'м', KeyB: 'и', KeyN: 'т', KeyM: 'ь', Comma: 'б', Period: 'ю', Slash: '.', Backquote: 'ё' }
const EN = { BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`' }
const ANY = { Minus: '-', Equal: '=', Backslash: '\\', Space: ' ' }
const charFor = (code) => {
  if (ANY[code]) return ANY[code]
  if (code.startsWith('Digit')) return code.slice(5)
  if (lang === 'ru') return RU[code] || ''
  return EN[code] || (code.startsWith('Key') ? code.slice(3) : '')
}
const probe = document.createElement('p')
probe.className = 'typed'
probe.style.cssText = 'position:fixed;visibility:hidden;left:0;right:auto;z-index:-1'
document.body.append(probe)
function widths(text) {
  return [25, 151].map((w) => { probe.style.fontStretch = `${w}%`; probe.textContent = text; return probe.getBoundingClientRect().width })
}
// Чем длиннее слово, тем уже буквы: строка всегда занимает одно место
function fit(text) {
  if (!text) return
  const room = MOBILE ? innerWidth - 62 : Math.min(innerWidth, (innerHeight * 1512) / 945) * 0.80
  const [thin, wide] = widths(text)
  const w = 25 + 126 * clamp((room - thin) / Math.max(1, wide - thin))
  typedBox.style.fontStretch = `${w.toFixed(1)}%`
  typedBox.style.fontSize = thin > room ? `${(parseFloat(getComputedStyle(probe).fontSize) * room) / thin}px` : ''
}
function show(text) {
  if (text === shown) return
  const old = [...shown]
  const next = [...text]
  let same = 0
  while (same < old.length && same < next.length && old[same] === next[same]) same += 1
  while (typedBox.childElementCount > same) typedBox.lastElementChild.remove()
  next.slice(same).forEach((c) => {
    const el = document.createElement('span')
    el.textContent = c === ' ' ? '\u00a0' : c
    typedBox.append(el)
    if (!calm) gsap.fromTo(el, { scaleY: 0.1 }, { scaleY: 1, duration: 0.42, ease: 'back.out(3.2)' })
  })
  shown = text
  fit(text)
}
function type(char) {
  if (typed === null) typed = ''
  if (char === '\b') typed = [...typed].slice(0, -1).join('')
  else if (char === '\n') typed = ''
  else {
    if (/[а-яё]/i.test(char)) lang = 'ru'
    else if (/[a-z]/i.test(char)) lang = 'en'
    typed = [...(typed + char.toUpperCase())].slice(-18).join('')
  }
  show(typed)
}
const canType = () => stage && time > T.type - 0.35 && time < T.typeEnd
const inHero = () => stage && time < T.press
function hit(code, char) {
  const k = stage.board.down(code)
  if (!k) return
  sound.press(current().kind, 0.85 * loudness(code), pan(k), loudness(code))
  if (inHero()) heroLetter(code)
  if (canType() && char) type(char)
  wake()
}
function lift(code) {
  const k = stage.board.up(code)
  if (k) sound.release(current().kind, 0.35, pan(k))
  wake()
}
addEventListener('keydown', (e) => {
  if (!stage || e.ctrlKey || e.metaKey || e.altKey || !(canType() || inHero())) return
  if (e.target.closest('a, button') && ['Space', 'Enter'].includes(e.code)) return
  if (canType() && ['Space', 'Quote', 'Slash', 'Backspace'].includes(e.code)) e.preventDefault()
  if (e.repeat && !['Backspace'].includes(e.code)) return
  const char = e.code === 'Backspace' ? '\b' : e.code === 'Enter' ? '\n' : e.key.length === 1 ? e.key : ''
  hit(e.code, char)
})
addEventListener('keyup', (e) => { if (stage && stage.board.byCode[e.code]?.target) lift(e.code) })
addEventListener('blur', () => { stage?.board.releaseAll(); wake() })

// мышь: наклон за курсором и клик по клавишам
let mouseKey = null
const pressable = (e) => stage && (canType() || inHero()) && !e.target.closest('a, button')
addEventListener('pointermove', (e) => {
  if (!stage || e.pointerType === 'touch') return
  stage.pointer.tx = (e.clientX / innerWidth) * 2 - 1
  stage.pointer.ty = (e.clientY / innerHeight) * 2 - 1
  document.body.classList.toggle('can-press', Boolean(pressable(e) && stage.pick(e.clientX, e.clientY)))
  wake()
})
const charOf = (code) => (code === 'Backspace' ? '\b' : code === 'Enter' ? '\n' : charFor(code))
let touch = null // палец: сначала ждём, вдруг это прокрутка
addEventListener('pointerdown', (e) => {
  touch = null
  if (e.button !== 0 || !pressable(e)) return
  const k = stage.pick(e.clientX, e.clientY)
  if (!k) return
  if (e.pointerType === 'touch') { touch = { code: k.code, x: e.clientX, y: e.clientY }; return }
  e.preventDefault()
  mouseKey = k.code
  hit(k.code, charOf(k.code))
})
const mouseUp = () => { if (mouseKey) { const c = mouseKey; mouseKey = null; setTimeout(() => lift(c), 70) } }
addEventListener('pointerup', (e) => {
  if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 12) tap(touch.code, charOf(touch.code))
  touch = null
  mouseUp()
})
addEventListener('pointercancel', () => { touch = null; mouseUp() })
function tap(code, char) { hit(code, char); setTimeout(() => lift(code), 110) }

// телефон: можно открыть его клавиатуру, буквы нажимают те же клавиши на модели
if (matchMedia('(pointer: coarse)').matches) {
  $('[data-hint]').innerHTML = 'Нажимайте клавиши пальцем'
  const input = $('[data-phone-input]')
  const button = $('[data-phone-keys]')
  button.hidden = false
  const codes = Object.fromEntries([...Object.entries(EN), ...Object.entries(ANY), ...Object.entries(RU)].map(([c, ch]) => [ch, c]))
  const codeFor = (ch) => { const c = ch.toLowerCase(); return codes[c] || (/[a-z]/.test(c) ? `Key${c.toUpperCase()}` : /\d/.test(c) ? `Digit${c}` : 'Space') }
  button.addEventListener('click', () => { input.value = '\u200b'; input.focus({ preventScroll: true }) })
  input.addEventListener('input', () => {
    if (!canType()) { input.blur(); return }
    const text = input.value.replace(/\u200b/g, '')
    if (!input.value) tap('Backspace', '\b')
    ;[...text].forEach((ch) => tap(codeFor(ch), ch))
    input.value = '\u200b' // невидимый символ, чтобы ловить стирание
  })
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); e.stopPropagation() })
}
// поворот экрана меняет раскладку целиком
matchMedia('(max-aspect-ratio: 1/1)').addEventListener('change', () => location.reload())

// ---------- цвета ----------
let chosen = null // выбор посетителя действует, пока он в этом разделе
function capsSet(t) {
  if (t < T.enter + 0.05 || t > T.dark + 0.36) return 'stock'
  return chosen || (t < T.lime ? 'graphite' : t < T.retro ? 'lime' : 'retro')
}
let shownSet = ''
function updateCaps(t) {
  if (t < T.enter || t > T.dark + 0.36) chosen = null
  const set = capsSet(t)
  const dark = t > T.dark + 0.3
  stage.board.recolor(set, now, { graphite: 'Enter', lime: 'KeyK', retro: 'Escape' }[set] || 'KeyK', calm || dark)
  if (shownSet === set || !CAPS[set]) return
  shownSet = set
  $$('.cap').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === set))
  const c = CAPS[set]
  $('[data-caps-about]').innerHTML = `${c.about}. <span class="nowrap">Отдельно ${rub(c.price)}</span>`
}
$$('.cap').forEach((b) => b.addEventListener('click', () => {
  chosen = b.dataset.id
  updateCaps(time)
  sound.press(current().kind, 1, 0, 1.3)
  $('[data-live]').textContent = `Набор ${CAPS[chosen].name}`
  wake()
}))

// ---------- вступление: луч света и волна, которая печатает KLAK ----------
const intro = { t: 0, on: !calm, letters: [2.15, 2.4, 2.65, 2.92], codes: ['KeyK', 'KeyL', 'KeyA', 'KeyK'], done: 0 }
const klak = $$('.klak__l b')
function heroLetter(code) {
  intro.codes.forEach((c, i) => { if (c === code) gsap.fromTo(klak[i], { scaleY: 0.72 }, { scaleY: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.45)', overwrite: true }) })
}
S.intro = (k) => {
  let v = S.enter && k.code === 'Enter' ? S.enter : 0
  if (intro.on && intro.t < 4.2) {
    const x = (k.origin.x + 16.5) / 33
    const a = (intro.t - 0.98 - x * 0.62) / 0.26 // волна бежит во втором кадре вступления
    if (a > 0 && a < 1) v = Math.max(v, Math.sin(a * Math.PI) * 0.9)
    intro.codes.forEach((c, i) => { if (c === k.code) { const b = (intro.t - intro.letters[i] + 0.07) / 0.2; if (b > 0 && b < 1) v = Math.max(v, Math.sin(b * Math.PI)) } })
  }
  return v
}
function playIntro(dt) {
  if (!intro.on) return false
  intro.t += dt
  const { t } = intro
  const cuts = t < DETAILS[0].until ? 0 : t < DETAILS[1].until ? 1 : 2
  root.classList.toggle('is-detail', cuts < 2)
  if (cuts !== intro.cut) { intro.cut = cuts; if (cuts) sound.press('tactile', 0.6, 0, 1.2) }
  while (intro.done < 4 && t >= intro.letters[intro.done]) {
    gsap.fromTo(klak[intro.done], { scaleY: 0 }, { scaleY: 1, duration: 0.7, ease: 'elastic.out(1, 0.5)' })
    intro.done += 1
  }
  return t < 4.4
}
function finishIntro() {
  root.classList.remove('is-detail')
  intro.on = false
  gsap.killTweensOf(klak)
  gsap.set(klak, { scaleY: 1 })
}
// луч ходит по корпусу, пока открыт первый экран
const beam = { from: -40, to: 44, period: 7.5, length: 2.4 }

// ---------- раздел, шкала, звуки переходов ----------
const section = () => { let r = null; SECTIONS.forEach((s) => { if (time >= s.from && time <= s.to) r = s }); return r }
const fill = $('.gauge__fill')
const setFill = (v) => { fill.style.transform = MOBILE ? `scaleX(${v})` : `scaleY(${v})` }
const value = $('.gauge__value')
const ticks = $$('.gauge a')
const cues = [
  [T.press + 0.28, () => sound.press('tactile', 1.2, 0, 1.6)],
  [T.burst + 0.2, () => sound.release('linear', 1.2)],
  [T.out + 0.8, () => sound.press('clicky', 0.8, 0, 1.3)],
  [T.typeEnd + 0.11, () => sound.press(current().kind, 1.2, 0.4, 1.4)],
  [T.land, () => sound.thud()],
  [T.land + 0.5, () => sound.press('tactile', 0.5, -0.3, 1.2)],
]
let word = 0
function onTime(t) {
  const prev = time
  time = t
  SECTIONS.forEach((s, i) => {
    document.getElementById(s.id).classList.toggle('is-on', t >= s.from && t <= s.to)
    const next = SECTIONS[i + 1]
    ticks[i].toggleAttribute('aria-current', t >= s.from && (!next || t < next.from))
  })
  setFill(t / T.end)
  const h = gauge.offsetHeight
  value.textContent = `${comma((t / T.end) * 3.8)} мм`
  value.style.transform = t < 0.6 ? `translate(-22px, ${-30 + (t / 0.6) * 20}px)` : `translateY(${(t / T.end) * h - 11}px)`
  value.style.opacity = t > 4.7 && t < 7.8 ? 0 : 1
  if (Math.abs(t - prev) < 1.2) cues.forEach(([at, fn]) => { if ((prev < at && t >= at) || (prev > at && t <= at)) fn() })
  if (t > 0.05 && intro.on) finishIntro()

  // слово «Печатай» и нажатые клавиши
  const n = Math.round(S.word)
  if (t < T.type - 0.4 || t > T.caps) typed = null
  if (typed === null && t > 7.6 && t < 11.1) {
    if (n > word && n <= DEMO_WORD.length && Math.abs(t - prev) < 1) { const code = DEMO_WORD[n - 1][1]; const k = stage.board.down(code); sound.press(current().kind, 0.7, pan(k)); setTimeout(() => { stage.board.up(code); wake() }, 110) }
    show(DEMO_WORD.slice(0, n).map(([c]) => c.toUpperCase()).join(''))
  }
  word = n
  // удар сбивает буквы, начиная с ближних к Enter
  typedBox.classList.toggle('is-knocked', S.knock > 0)
  ;[...typedBox.children].forEach((el, i, all) => {
    const p = clamp((S.knock - ((all.length - 1 - i) / Math.max(1, all.length)) * 0.55) / 0.45)
    el.style.translate = p ? `${-p * 160}px ${(p * p * 900 - p * 260).toFixed(1)}px` : ''
    el.style.rotate = p ? `${-p * (50 + (i * 37) % 60)}deg` : ''
    el.style.opacity = p >= 1 ? 0 : ''
  })
  updateCaps(t)
  wake()
}

// ---------- запуск ----------
const vars = {}
const setVar = (n, v) => { if (vars[n] !== v) { vars[n] = v; root.style.setProperty(n, v) } }
let slow = 0
function tick(_, deltaMs) {
  const dt = Math.min(0.05, deltaMs / 1000)
  now += Math.min(0.25, deltaMs / 1000)
  const hero = time < T.press && !calm
  const running = playIntro(Math.min(0.2, deltaMs / 1000))
  if (running || hero) wake(2)
  if (awake <= 0 || document.hidden) return
  awake -= 1
  updateSwitch()
  const s = S
  const lit = { keyI: s.keyI, envI: s.envI, rimI: s.rimI, glow: s.glow, follow: s.follow }
  let pose = null
  s.knob = 0
  if (time < T.burst) {
    // вступление: два крупных плана склейками, потом вся клавиатура. Дальше по корпусу ходит луч
    const gone = clamp((time - T.press + 0.1) / 0.45)
    const detail = intro.on ? DETAILS.findIndex((d) => intro.t < d.until) : -1
    if (detail >= 0) {
      pose = Object.fromEntries(Object.keys(DETAILS[0].pose).map((k) => [k, s[k]]))
      Object.assign(s, DETAILS[detail].pose, { follow: 0 })
      pose.follow = lit.follow
      s.knob = -intro.t * 1.9
      s.stripX = detail ? -30 + (intro.t - 0.95) * 62 : 2 + intro.t * 24
      s.stripI = 3.2
      s.keyI *= 0.32
      s.envI *= 0.62
    } else {
      const rise = calm || !intro.on ? 1 : clamp((intro.t - 1.9) / 1.3)
      const x = clamp((now % beam.period) / beam.length)
      s.stripX = beam.from + (beam.to - beam.from) * x
      s.stripI = calm ? 0 : Math.sin(x * Math.PI) * 6 * (1 - gone)
      s.keyI *= 0.35 + 0.65 * rise
      s.envI *= 0.4 + 0.6 * rise
    }
  } else s.stripI = 0
  const busy = stage.frame(s, now, dt)
  Object.assign(S, pose, lit)
  setVar('--bg-a', `#${stage.mood.a.getHexString()}`)
  setVar('--bg-b', `#${stage.mood.b.getHexString()}`)
  if (busy) wake(2)
  // если видеокарта не успевает, снижаем чёткость, а не плавность
  // порог выше 33 мс: в режиме энергосбережения телефон сам держит 30 кадров, это не повод мылить картинку
  const least = MOBILE ? 1.5 : 1
  slow = deltaMs > (MOBILE ? 40 : 24) ? slow + 1 : Math.max(0, slow - 1)
  if (slow > 45 && stage.size.dpr > least) { stage.size.cap = Math.max(least, stage.size.dpr - 0.25); stage.resize(); slow = 0 }
}

async function start() {
  const canvas = $('.scene')
  const load = { v: 0 }
  value.style.transform = 'translate(-22px, -30px)'
  try {
    await Promise.all([document.fonts.load('1000 100px Flex', 'KПр'), document.fonts.load('400 16px Flex', 'аa₽')])
    stage = await createStage(canvas, { calm, mobile: MOBILE, onProgress: (p) => { load.v = Math.min(1, p); setFill(load.v) } })
  } catch (error) {
    console.warn('3D-сцена не запустилась:', error.message)
    root.classList.add('no-webgl')
    finishIntro()
    return
  }
  const tl = createStory()
  setSwitch(switchId, false)
  // прогрев: один раз рисуем каждый раздел, чтобы шейдеры собрались до первого скролла
  ;[3.4, 4.5, 6.2, 9.2, 11.6, 15].forEach((t) => { tl.time(t); stage.frame(S, 0, 0.016) })
  tl.time(0)
  $('.track').style.height = `calc(100vh + ${T.end * 100 * SCREENS}vh)`
  if (calm) {
    finishIntro()
    // спокойная версия: без пролётов, разделы сменяются целиком
    let last = -1
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: ({ progress }) => {
        const t = progress * T.end
        let i = 0
        SECTIONS.forEach((s, n) => { if (n && t >= (s.from + SECTIONS[n - 1].to) / 2) i = n })
        const at = SECTIONS[i].id === 'switch' ? Math.min(T.strokeB, Math.max(T.inside, t)) : SECTIONS[i].id === 'caps' ? Math.min(T.dark - 0.1, Math.max(T.caps + 0.1, t)) : SECTIONS[i].rest
        if (i !== last) { canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); last = i }
        tl.time(at)
        onTime(at)
      },
    })
    tl.time(SECTIONS[0].rest)
    onTime(SECTIONS[0].rest)
  } else {
    ScrollTrigger.create({ start: 0, end: 'max', scrub: 0.3, animation: tl })
    tl.eventCallback('onUpdate', () => onTime(tl.time()))
    onTime(0)
    if (scrollY > innerHeight * 0.3) finishIntro()
  }
  ScrollTrigger.refresh()
  gsap.ticker.add(tick)
  let lastW = innerWidth
  addEventListener('resize', () => { if (MOBILE && innerWidth === lastW) return; lastW = innerWidth; stage.resize(); shown && fit(shown); wake(5) })
  root.classList.add('is-ready')
  if (import.meta.env.DEV) window.__klak = { gsap, programs: () => stage.renderer.info.programs.length, stage, intro, state: S, tl, sound, get time() { return time }, get typed() { return shown } }
}
start()
