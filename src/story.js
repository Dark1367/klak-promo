import gsap from 'gsap'
import { orbit, shot } from './scene/stage.js'

// Узкий экран: свои ракурсы и своё расположение текста
export const MOBILE = matchMedia('(max-aspect-ratio: 1/1)').matches

// Время истории: 1 единица это один «экран» прокрутки. Всё движение описано здесь, одним таймлайном
export const T = {
  hero: 0, press: 0.6, burst: 1.0, layers: 1.8, out: 4.0, inside: 5.3, strokeA: 5.4, strokeB: 6.9, exit: 7.2,
  type: 8.5, typeEnd: 10.1, enter: 10.25, caps: 11.0, lime: 11.45, retro: 12.35, dark: 13.2, drop: 13.75, land: 14.05, final: 14.7, end: 15.2,
}
export const SECTIONS = [
  { id: 'hero', label: 'Начало', from: 0, to: 1.75, rest: 0.2 },
  { id: 'layers', label: 'Разбор', from: 1.2, to: 4.75, rest: 3.4 },
  { id: 'switch', label: 'Свитч', from: 4.6, to: 7.85, rest: 5.38 },
  { id: 'type', label: 'Печать', from: 7.75, to: 11.0, rest: 9.2 },
  { id: 'caps', label: 'Цвета', from: 10.6, to: 13.62, rest: 11.2 },
  { id: 'final', label: 'Цена', from: 13.9, to: 99, rest: 15.1 },
]
export const DEMO_WORD = [['П', 'KeyG'], ['е', 'KeyT'], ['ч', 'KeyX'], ['а', 'KeyF'], ['т', 'KeyN'], ['а', 'KeyF'], ['й', 'KeyQ']]

const DESKTOP_POSE = {
  hero: shot({ pos: [-13, -50, 30], to: [0, 1, 2.4], lens: 54, shift: [0, 0.096] }),
  layers: shot({ pos: [-22, -58, 33], to: [0, 0, 6.4], lens: 45, shift: [-0.145, 0.005] }),
  type: shot({ pos: [0, -27, 45], to: [0, 1.4, 2.4], lens: 44, shift: [0, 0.083] }),
  caps: shot({ pos: [-10, -50, 40], to: [0, 0.6, 2.4], lens: 50, shift: [-0.015, -0.035] }),
  final: shot({ pos: [-22, -52, 30], to: [0, 0, 2.2], lens: 40, shift: [-0.155, 0.045] }),
}
const PHONE_POSE = {
  hero: orbit({ to: [0, 1, 0], az: -44, el: 50, dist: 70, lens: 68, cy: 0.55 }),
  layers: orbit({ to: [0, 6.6, 0], az: -27, el: 25, dist: 80, lens: 71, cy: 0.445 }),
  type: orbit({ to: [0, 1, 0], az: 0, el: 62, dist: 66, lens: 65, cy: 0.565 }),
  caps: orbit({ to: [0, 1, 0], az: -40, el: 48, dist: 70, lens: 67, cy: 0.455 }),
  final: orbit({ to: [0, 1, 0], az: -38, el: 42, dist: 72, lens: 66, cy: 0.585 }),
}
const POSE = MOBILE ? PHONE_POSE : DESKTOP_POSE
// Вступление: камера стоит, кадры сменяются склейками, как в монтаже
export const DETAILS = MOBILE ? [
  { until: 0.95, pose: orbit({ to: [13.2, 2.4, -4.2], az: -34, el: 26, dist: 17, lens: 66, cy: 0.5 }) },
  { until: 1.9, pose: orbit({ to: [-8, 1.4, 3], az: -58, el: 24, dist: 30, lens: 58, cy: 0.5 }) },
] : [
  { until: 0.95, pose: shot({ pos: [6.5, -7.5, 7.4], to: [13.0, 5.6, 3.4], lens: 50 }) }, // крутилка с насечкой
  { until: 1.9, pose: shot({ pos: [-24, -15.5, 6.0], to: [-3, -3.2, 2.3], lens: 50 }) }, // волна по рядам, взгляд вдоль корпуса
]
const HOME = { bx: 0, by: 2.45, bz: 0, rx: 6, ry: 0, rz: 0 }

export const state = {
  ...POSE.hero, ...HOME, follow: 1,
  burst: 0, capsY: 0, swY: 0, plateY: 0, pcbY: 0, bodyY: 0, pressAll: 0, shock: 0, enter: 0, knob: 0,
  solo: 0, showX: 15, showY: -21, showDx: MOBILE ? 0 : -0.05, showCy: MOBILE ? 0.385 : 0.485, cut: 0, seat: 0, raw: 0, stroke: 0, cable: 0, floor: 0, word: 0, knock: 0,
  keyI: 1.5, rimI: 0.9, envI: 0.42, envR: 0, glow: 0, stripI: 0, stripX: -34,
}

const $$ = (s) => [...document.querySelectorAll(s)]

// Затухающий отскок: ход вниз, щелчок, отдача
const press = (p) => 1 - Math.exp(-6.2 * p) * Math.cos(9.5 * p) * (1 - p)

export function createStory() {
  const S = state
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none', duration: 0.5 } })
  const tall = MOBILE ? 1.25 : 1 // на высоком экране слои расходятся сильнее
  const cam = (pose, at, duration, ease = 'power2.inOut') => tl.to(S, { ...pose, duration, ease }, at)

  // ---------- 1 → 2. Нажатие плющит буквы, отдача поднимает кейкапы ровной волной ----------
  tl.to(S, { pressAll: 1, duration: 0.3, ease: 'power3.in' }, T.press)
    .to(S, { by: 1.5, duration: 0.36, ease: 'power3.in' }, T.press)
    .to('.klak__l', { scaleY: 0.045, duration: 0.3, ease: 'power3.in', stagger: 0.035 }, T.press)
    .to('.klak__l', { scaleX: 0, duration: 0.22, ease: 'power2.in', stagger: { each: 0.03, from: 'end' } }, T.press + 0.42)
    .to('.hero__lead span', { xPercent: 130, duration: 0.3, ease: 'power2.in', stagger: 0.05 }, T.press)
    .to(S, { pressAll: 0, duration: 0.12 }, T.burst)
    .to(S, { by: HOME.by, duration: 0.7, ease: press }, T.burst)
    .set(S, { capsY: 12.4 * tall }, T.burst + 0.02)
    .to(S, { burst: 1, duration: 1.3 }, T.burst + 0.03)
    .to(S, { follow: 0.35, duration: 0.6 }, T.burst)
  cam(POSE.layers, T.burst, 1.2, 'power1.inOut')

  // ---------- 2. Слои расходятся по очереди ----------
  tl.to(S, { swY: 7.6 * tall, duration: 0.8, ease: press }, 1.95)
    .to(S, { plateY: 4.2 * tall, duration: 0.8, ease: press }, 2.2)
    .to(S, { pcbY: 1.5 * tall, duration: 0.8, ease: press }, 2.4)
    .to(S, { bodyY: -2.4 * tall, duration: 0.8, ease: press }, 2.65)
    .to(S, { envR: 26, envI: 0.5, keyI: 1.6, rimI: 1.1, duration: 1.9 }, 1.6)
  // буквы заголовка поднимаются той же волной, что и клавиши
  const letters = $$('.layers__title i')
  tl.fromTo(letters, { yPercent: 130, scaleY: 0.1, autoAlpha: 0, transformOrigin: '50% 100%' }, { yPercent: 0, scaleY: 1, autoAlpha: 1, duration: 0.5, ease: press, stagger: 0.05 }, 1.3)
  $$('.labels li').forEach((li, i) => {
    const at = [1.95, 2.2, 2.55, 2.85][i]
    tl.fromTo(li.querySelector('i'), { scaleX: 0 }, { scaleX: 1, duration: 0.28, ease: 'power2.out' }, at)
      .fromTo(li.querySelectorAll('h3, p'), { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.3, ease: 'power2.out', stagger: 0.06 }, at + 0.16)
      .to(li, { x: -40, scaleX: 0, transformOrigin: '0% 50%', duration: 0.24, ease: 'power2.in' }, T.out + i * 0.06)
  })
  tl.to(letters, { scaleX: 0, duration: 0.24, ease: 'power2.in', stagger: 0.02 }, T.out)

  // ---------- 2 → 3. Камера стоит: клавиатура уходит вниз, а свитч K выходит к зрителю и раскрывается ----------
  tl.to(S, { solo: 1, duration: 0.95, ease: 'power2.inOut' }, T.out)
    .to(S, { by: MOBILE ? -150 : -46, rx: 24, duration: 0.95, ease: 'power2.in' }, T.out + 0.08)
    .to(S, { follow: 0.12, envR: 40, envI: 0.95, keyI: 2.0, rimI: 1.8, duration: 0.8 }, T.out + 0.2)
    .to(S, { seat: 1, duration: 0.42, ease: press }, T.out + 0.72) // плата защёлкивается снизу
    .to(S, { cut: 1, duration: 0.45, ease: 'power1.inOut' }, T.out + 0.9)
    .fromTo('.switch__title span', { clipPath: 'inset(-10% 100% -10% 0%)' }, { clipPath: 'inset(-10% -5% -10% 0%)', duration: 0.4, ease: 'power1.inOut', stagger: 0.08 }, 4.75)
    .fromTo('.stroke', MOBILE ? { clipPath: 'inset(0% 100% 0% 0%)' } : { yPercent: 160 }, MOBILE ? { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.4, ease: 'power2.out' } : { yPercent: 0, duration: 0.4, ease: 'power3.out' }, 4.9)
    .fromTo('.pick', { scaleX: 0, transformOrigin: '100% 50%' }, { scaleX: 1, duration: 0.36, ease: 'power3.out', stagger: 0.07 }, 4.85)

  // ---------- 3. Скролл давит на шток ----------
  tl.to(S, { raw: 1, duration: T.strokeB - T.strokeA }, T.strokeA)
    .to(S, { showY: -8, showX: 11, duration: T.exit - T.inside, ease: 'sine.inOut' }, T.inside)

  // ---------- 3 → 4. Свитч закрывается и ныряет в гнездо, кейкапы опускаются волной ----------
  tl.to(S, { raw: 0, duration: 0.2, ease: 'power3.out' }, T.exit)
    .to('.switch__title', { yPercent: -420, duration: 0.3, ease: 'power2.in' }, T.exit)
    .to('.stroke, .picker', MOBILE ? { y: () => innerHeight * 0.55, duration: 0.24, ease: 'power2.in' } : { yPercent: -420, duration: 0.3, ease: 'power2.in', stagger: 0.02 }, T.exit)
    .to(S, { cut: 0, duration: 0.24, ease: 'power2.in' }, T.exit + 0.04)
    .to(S, { seat: 0, duration: 0.24, ease: 'power2.in' }, T.exit + 0.16)
    .set(S, { ...POSE.type, ry: 0, bodyY: 0, pcbY: 0, plateY: 0, swY: 0, capsY: 9, ...(MOBILE ? { by: HOME.by, bz: 78 } : {}) }, T.exit + 0.02) // на телефоне клавиатура въезжает снизу экрана
    .to(S, { by: HOME.by, bz: 0, rx: HOME.rx, duration: 0.5, ease: 'power3.out' }, T.exit + 0.3)
    .to(S, { solo: 0, duration: 0.5, ease: 'power2.in' }, T.exit + 0.36)
    .to(S, { burst: 0, duration: 0.7 }, T.exit + 0.62)
    .to(S, { envR: 0, envI: 0.42, keyI: 1.4, rimI: 0.8, duration: 0.6 }, T.exit + 0.3)

  // ---------- 4. Слово набирается само, дальше печатает посетитель ----------
  tl.to(S, { word: DEMO_WORD.length, duration: 0.62 }, 8.3)
    .fromTo('.type__hint', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'steps(28)' }, 8.15)
    .fromTo('.type__switch', { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.4, ease: 'steps(14)' }, 8.3)

  // ---------- 4 → 5. Удар по Enter, волна сбивает буквы и красит клавиши ----------
  tl.to(S, { enter: 1, duration: 0.12, ease: 'power3.in' }, T.typeEnd)
    .to(S, { enter: 0, duration: 0.14 }, T.enter)
    .to(S, { shock: 1, duration: 0.75, ease: 'power1.out' }, T.enter)
    .to(S, { knock: 1, duration: 0.46 }, T.enter)
    .to(S, { glow: 0.7, duration: 0.5 }, T.enter)
    .to('.type__hint', MOBILE ? { scaleX: 0, transformOrigin: '0% 50%', duration: 0.2, ease: 'power2.in' } : { yPercent: -260, duration: 0.3, ease: 'power2.in' }, T.enter)
    .to('.type__switch', { yPercent: MOBILE ? 260 : -260, duration: 0.3, ease: 'power2.in' }, T.enter)
  cam(POSE.caps, T.enter + 0.1, 0.75, 'power2.inOut')
  tl.fromTo('.caps__info > *', { rotationX: -90, transformOrigin: '50% 100% -20px' }, { rotationX: 0, duration: 0.35, ease: 'power2.out', stagger: 0.08 }, 10.72)
    .fromTo('.cap', { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: press, stagger: 0.09 }, 10.68)
    .to(S, { az: POSE.caps.az + 15, envR: -34, duration: 2.1, ease: 'sine.inOut' }, T.caps)
    .set(S, { shock: 0 }, T.caps + 0.1)

  // ---------- 5 → 6. Свет гаснет, клавиатура падает на стол ----------
  tl.to(S, { keyI: 0, rimI: 0.25, envI: 0.02, glow: 0, duration: 0.36, ease: 'power2.in' }, T.dark)
    .to('.cap', { opacity: 0, duration: 0.16, stagger: 0.09, ease: 'steps(3)' }, T.dark)
    .to('.caps__info > *', { autoAlpha: 0, duration: 0.02, stagger: 0.04 }, T.dark)
    .to(S, { by: 13, rx: -8, rz: 7, follow: 0.05, duration: 0.42, ease: 'power2.out' }, T.dark + 0.1)
    .set(S, { ...POSE.final }, T.dark + 0.5) // склейка в темноте
    .to(S, { by: HOME.by, rx: HOME.rx, rz: 0, duration: 0.3, ease: 'power3.in' }, T.drop)
    .to(S, { floor: 1, keyI: 1.7, rimI: 0.8, envI: 0.38, envR: 0, duration: 0.2, ease: 'power2.out' }, T.land - 0.05)
    .to(S, { rz: -1.1, by: HOME.by + 0.5, duration: 0.09, ease: 'power2.out' }, T.land)
    .to(S, { rz: 0, by: HOME.by, duration: 0.1, ease: 'power2.in' }, T.land + 0.09)
    .to(S, { cable: MOBILE ? 0 : 1, duration: 0.42, ease: 'power3.out' }, T.land + 0.16)
    .fromTo('.price span', { yPercent: -260, scaleY: 1.5 }, { yPercent: 0, scaleY: 1, duration: 0.3, ease: 'power3.in', stagger: 0.03 }, T.land - 0.16)
    .to('.price span', { keyframes: [{ scaleY: 0.72, duration: 0.05 }, { scaleY: 1.06, duration: 0.07 }, { scaleY: 1, duration: 0.06 }], stagger: 0.03 }, T.land + 0.14)
    .fromTo('.buy > *', { x: -60, clipPath: 'inset(-10% 100% -40% -2%)' }, { x: 0, clipPath: 'inset(-10% -10% -40% -2%)', duration: 0.32, ease: 'power3.out', stagger: 0.07 }, T.land + 0.2)
    .fromTo('.footer span', { yPercent: 220 }, { yPercent: 0, duration: 0.25, ease: 'power2.out', stagger: 0.06 }, T.land + 0.35)
    .set({}, {}, T.end)
  return tl
}
