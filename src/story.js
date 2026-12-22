import gsap from 'gsap'
import { shot } from './scene/stage.js'

// Время истории: 1 единица это один «экран» прокрутки. Всё движение описано здесь, одним таймлайном
export const T = {
  hero: 0, press: 0.6, burst: 1.0, layers: 1.8, layersRest: 3.3, dive: 4.0, inside: 5.4, strokeA: 5.5, strokeB: 6.9, exit: 7.2,
  type: 8.5, typeEnd: 10.1, enter: 10.25, caps: 11.0, retro: 12.1, dark: 13.2, drop: 13.75, land: 14.05, final: 14.7, end: 15.2,
}
export const SECTIONS = [
  { id: 'hero', label: 'Начало', from: 0, to: 1.75, rest: 0.2 },
  { id: 'layers', label: 'Разбор', from: 1.2, to: 4.75, rest: 3.4 },
  { id: 'switch', label: 'Свитч', from: 4.7, to: 7.85, rest: 5.45 },
  { id: 'type', label: 'Печать', from: 7.75, to: 11.0, rest: 9.2 },
  { id: 'caps', label: 'Цвета', from: 10.6, to: 13.62, rest: 11.4 },
  { id: 'final', label: 'Цена', from: 13.9, to: 99, rest: 15.1 },
]
export const DEMO_WORD = [['П', 'KeyG'], ['е', 'KeyT'], ['ч', 'KeyX'], ['а', 'KeyF'], ['т', 'KeyN'], ['а', 'KeyF'], ['й', 'KeyQ']]

const POSE = {
  hero: shot({ pos: [-13, -50, 30], to: [0, 1, 2.2], lens: 55, shift: [0, 0.098] }),
  layers: shot({ pos: [-26, -58, 32], to: [0, 0, 6.2], lens: 46, shift: [-0.13, 0] }),
  dive: shot({ pos: [0.6, -14, 13], to: [2.14, -0.95, 4], lens: 52 }),
  inside: shot({ pos: [2.143 - 1.7, -0.95 - 6.4, 1.62], to: [2.143, -0.95, -0.12], lens: 63, shift: [0.03, 0.02] }),
  type: shot({ pos: [0, -27, 45], to: [0, 1.4, 2], lens: 46, shift: [0, 0.095] }),
  caps: shot({ pos: [-10, -50, 40], to: [0, 0.6, 2], lens: 51, shift: [-0.015, -0.035] }),
  final: shot({ pos: [-24, -52, 30], to: [0, 0, 2], lens: 41, shift: [-0.155, 0.045] }),
}
const HOME = { bx: 0, by: 2.0985, bz: 0, rx: 6, ry: 0, rz: 0 }

export const state = {
  ...POSE.hero, ...HOME, follow: 1,
  burst: 0, capsY: 0, swY: 0, plateY: 0, pcbY: 0, bodyY: 0, away: 0, pressAll: 0, shock: 0, enter: 0,
  cut: 0, pull: 0, fogA: 200, fogB: 300, raw: 0, stroke: 0, cable: 0, floor: 0, word: 0, knock: 0,
  keyI: 1.7, rimI: 1.0, envI: 0.5, envR: 0, glow: 1, stripI: 0, stripX: -34,
}

const $ = (s) => document.querySelector(s)
const $$ = (s) => [...document.querySelectorAll(s)]

// Затухающий отскок: ход вниз, щелчок, отдача
const press = (p) => 1 - Math.exp(-6.2 * p) * Math.cos(9.5 * p) * (1 - p)

export function createStory() {
  const S = state
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none', duration: 0.5 } })
  const cam = (pose, at, duration, ease = 'power2.inOut') => tl.to(S, { ...pose, duration, ease }, at)

  // ---------- 1 → 2. Нажатие: клавиатура вжимается, буквы плющатся, отскок выбрасывает кейкапы ----------
  tl.to(S, { pressAll: 1, duration: 0.3, ease: 'power3.in' }, T.press)
    .to(S, { by: 1.1, duration: 0.36, ease: 'power3.in' }, T.press)
    .to('.klak__l', { scaleY: 0.045, duration: 0.3, ease: 'power3.in', stagger: 0.035 }, T.press)
    .to('.klak__l', { scaleX: 0, duration: 0.22, ease: 'power2.in', stagger: { each: 0.03, from: 'end' } }, T.press + 0.42)
    .to('.hero__lead span', { xPercent: 130, duration: 0.3, ease: 'power2.in', stagger: 0.05 }, T.press)
    .to(S, { pressAll: 0, duration: 0.12 }, T.burst)
    .to(S, { by: HOME.by, duration: 0.7, ease: press }, T.burst)
    .to(S, { burst: 1, capsY: 12.4, duration: 1.15 }, T.burst)
    .to(S, { follow: 0.35, glow: 0, duration: 0.6 }, T.burst)
  cam(POSE.layers, T.burst, 1.1, 'power2.inOut')

  // ---------- 2. Слои расходятся по очереди ----------
  tl.to(S, { swY: 7.6, duration: 0.8, ease: press }, 1.75)
    .to(S, { plateY: 4.2, duration: 0.8, ease: press }, 2.1)
    .to(S, { pcbY: 1.5, duration: 0.8, ease: press }, 2.3)
    .to(S, { bodyY: -2.4, duration: 0.8, ease: press }, 2.6)
    .to(S, { envR: 26, envI: 0.62, keyI: 2.1, rimI: 1.4, duration: 1.9 }, 1.6)
  // буквы заголовка вылетают вместе с кейкапами и садятся в строку
  const letters = $$('.layers__title i')
  tl.fromTo(letters, { yPercent: (i) => 190 + (i * 53) % 90, xPercent: (i) => ((i * 71) % 100) - 50, rotation: (i) => ((i * 97) % 120) - 60, scaleY: 0.2, autoAlpha: 0 },
    { yPercent: 0, xPercent: 0, rotation: 0, scaleY: 1, autoAlpha: 1, duration: 0.6, ease: press, stagger: 0.035 }, 1.3)
  $$('.labels li').forEach((li, i) => {
    const at = [1.75, 2.1, 2.45, 2.8][i]
    tl.fromTo(li.querySelector('i'), { scaleX: 0 }, { scaleX: 1, duration: 0.28, ease: 'power2.out' }, at)
      .fromTo(li.querySelectorAll('h3, p'), { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.3, ease: 'power2.out', stagger: 0.06 }, at + 0.16)
      .to(li, { x: -40, scaleX: 0, transformOrigin: '0% 50%', duration: 0.24, ease: 'power2.in' }, T.dive + i * 0.06)
  })
  tl.to(letters, { scaleX: 0, duration: 0.24, ease: 'power2.in', stagger: 0.02 }, T.dive)

  // ---------- 2 → 3. Камера ныряет к свитчу K, плоскость среза открывает его ----------
  tl.to(S, { away: 1, duration: 0.7 }, T.dive - 0.05)
  cam(POSE.dive, T.dive, 0.75, 'power2.in')
  tl.to(S, { swY: 0, plateY: 0, pcbY: 0, bodyY: 0, duration: 0.75, ease: 'power2.inOut' }, T.dive + 0.2)
    .to(S, { by: 0, rx: 0, follow: 0.12, duration: 0.75, ease: 'power2.inOut' }, T.dive + 0.2)
    .to(S, { envR: 60, envI: 0.7, keyI: 1.9, rimI: 1.3, glow: 0, duration: 0.9 }, T.dive + 0.3)
    .to(S, { pull: 1, duration: 0.55 }, 4.3)
    .to(S, { fogA: 1.5, fogB: 10, duration: 0.5 }, 4.7)
    .to(S, { cut: 1, duration: 0.72, ease: 'power1.inOut' }, 4.62)
  cam(POSE.inside, T.dive + 0.75, 0.65, 'power2.out')
  tl.fromTo('.switch__title span', { clipPath: 'inset(-10% 100% -10% 0%)' }, { clipPath: 'inset(-10% -5% -10% 0%)', duration: 0.4, ease: 'power1.inOut', stagger: 0.08 }, 4.8)
    .fromTo('.stroke', { yPercent: 160 }, { yPercent: 0, duration: 0.4, ease: 'power3.out' }, 5.0)
    .fromTo('.pick', { scaleX: 0, transformOrigin: '100% 50%' }, { scaleX: 1, duration: 0.36, ease: 'power3.out', stagger: 0.07 }, 4.95)

  // ---------- 3. Скролл давит на шток ----------
  tl.to(S, { raw: 1, duration: T.strokeB - T.strokeA }, T.strokeA)
    .to(S, { az: POSE.inside.az + 9, el: POSE.inside.el - 3, duration: T.exit - T.inside, ease: 'sine.inOut' }, T.inside)

  // ---------- 3 → 4. Пружина выталкивает камеру вверх, кейкапы садятся на места ----------
  tl.to(S, { raw: 0, duration: 0.22, ease: 'power3.out' }, T.exit)
    .to('.switch__title, .stroke, .picker', { yPercent: -320, duration: 0.5, ease: 'power3.in', stagger: 0.04 }, T.exit + 0.05)
    .to(S, { cut: 0, duration: 0.4, ease: 'power2.in' }, T.exit + 0.12)
    .to(S, { burst: 0, capsY: 0, duration: 0.01 }, T.exit - 0.05)
    .to(S, { pull: 0, duration: 0.45, ease: 'power2.out' }, T.exit + 0.12)
    .to(S, { fogA: 200, fogB: 300, duration: 0.3, ease: 'power2.in' }, T.exit + 0.1)
    .to(S, { away: 0, duration: 0.85 }, T.exit + 0.3)
    .to(S, { by: HOME.by, rx: HOME.rx, follow: 0.12, duration: 0.8, ease: 'power2.inOut' }, T.exit + 0.1)
    .to(S, { envR: 0, envI: 0.5, keyI: 1.6, rimI: 0.8, glow: 0.8, duration: 0.8 }, T.exit + 0.3)
  cam(POSE.type, T.exit + 0.08, 1.1, 'power3.inOut')

  // ---------- 4. Слово набирается само, дальше печатает посетитель ----------
  tl.to(S, { word: DEMO_WORD.length, duration: 0.62 }, 8.2)
    .fromTo('.type__hint', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'steps(28)' }, 8.15)
    .fromTo('.type__switch', { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.4, ease: 'steps(14)' }, 8.3)

  // ---------- 4 → 5. Удар по Enter, волна сбивает буквы и красит клавиши ----------
  tl.to(S, { enter: 1, duration: 0.12, ease: 'power3.in' }, T.typeEnd)
    .to(S, { enter: 0, duration: 0.14 }, T.enter)
    .to(S, { shock: 1, duration: 0.75, ease: 'power1.out' }, T.enter)
    .to(S, { knock: 1, duration: 0.46 }, T.enter)
    .to('.type__hint, .type__switch', { yPercent: -260, duration: 0.3, ease: 'power2.in' }, T.enter)
  cam(POSE.caps, T.enter + 0.1, 0.75, 'power2.inOut')
  tl.fromTo('.caps__info > *', { rotationX: -90, transformOrigin: '50% 100% -20px' }, { rotationX: 0, duration: 0.35, ease: 'power2.out', stagger: 0.08 }, 10.72)
    .fromTo('.cap', { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: press, stagger: 0.09 }, 10.68)
    .to(S, { az: POSE.caps.az + 15, envR: -34, duration: 2.1, ease: 'sine.inOut' }, T.caps)
    .to(S, { shock: 0, duration: 0.01 }, T.caps + 0.1)

  // ---------- 5 → 6. Свет гаснет, клавиатура падает на стол ----------
  tl.to(S, { keyI: 0, rimI: 0.25, envI: 0.02, glow: 0, duration: 0.36, ease: 'power2.in' }, T.dark)
    .to('.cap', { opacity: 0, duration: 0.16, stagger: 0.09, ease: 'steps(3)' }, T.dark)
    .to('.caps__info > *', { autoAlpha: 0, duration: 0.02, stagger: 0.04 }, T.dark)
    .to(S, { by: 15, rx: -8, rz: 7, follow: 0.05, duration: 0.42, ease: 'power2.out' }, T.dark + 0.1)
  cam(POSE.final, T.dark + 0.12, 0.42, 'power1.inOut')
  tl.to(S, { by: HOME.by, rx: HOME.rx, rz: 0, duration: 0.3, ease: 'power3.in' }, T.drop)
    .to(S, { floor: 1, keyI: 2.3, rimI: 0.9, envI: 0.45, envR: 0, glow: 0.8, duration: 0.2, ease: 'power2.out' }, T.land - 0.05)
    .to(S, { rz: -1.1, by: HOME.by + 0.5, duration: 0.09, ease: 'power2.out' }, T.land)
    .to(S, { rz: 0, by: HOME.by, duration: 0.1, ease: 'power2.in' }, T.land + 0.09)
    .to(S, { cable: 1, duration: 0.42, ease: 'power3.out' }, T.land + 0.16)
    .fromTo('.price span', { yPercent: -260, scaleY: 1.5 }, { yPercent: 0, scaleY: 1, duration: 0.3, ease: 'power3.in', stagger: 0.03 }, T.land - 0.16)
    .to('.price span', { keyframes: [{ scaleY: 0.72, duration: 0.05 }, { scaleY: 1.06, duration: 0.07 }, { scaleY: 1, duration: 0.06 }], stagger: 0.03 }, T.land + 0.14)
    .fromTo('.buy > *', { x: -60, clipPath: 'inset(-10% 100% -40% -2%)' }, { x: 0, clipPath: 'inset(-10% -10% -40% -2%)', duration: 0.32, ease: 'power3.out', stagger: 0.07 }, T.land + 0.2)
    .fromTo('.footer span', { yPercent: 220 }, { yPercent: 0, duration: 0.25, ease: 'power2.out', stagger: 0.06 }, T.land + 0.35)
    .set({}, {}, T.end)
  return tl
}
