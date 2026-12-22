import { Color } from 'three'

const hex = (h) => new Color(h)
const lin = (r, g, b) => new Color().setRGB(r, g, b)
const LIME = hex('#c8ff3d')
const LIGHT = lin(0.62, 0.64, 0.66)
const DARK_TEXT = lin(0.006, 0.007, 0.008)
const GRAPHITE = lin(0.036, 0.041, 0.05)
const DARK = lin(0.013, 0.0145, 0.018)

const isAlpha = (code) => /^(Key|Digit)/.test(code) || ['Quote', 'Comma', 'Minus', 'Period', 'Slash', 'Semicolon', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Backquote', 'Space'].includes(code)
const isLightF = (code) => /^F([1-4]|9|1[0-2])$/.test(code)

const STONE = lin(0.60, 0.585, 0.54)
const ASH = lin(0.175, 0.175, 0.172)

// stock: клавиатура по умолчанию, остальные три набора из магазина. Для клавиши: цвет кейкапа, латиница, кириллица
export const PALETTES = {
  stock: (code) => (code === 'KeyK' ? [LIME, DARK_TEXT, DARK_TEXT] : isAlpha(code) ? [STONE, lin(0.03, 0.032, 0.036), lin(0.17, 0.17, 0.165)] : [ASH, lin(0.55, 0.55, 0.53), LIGHT]),
  graphite: (code) => (code === 'KeyK' ? [LIME, DARK_TEXT, DARK_TEXT] : [isAlpha(code) || isLightF(code) ? GRAPHITE : DARK, LIGHT, LIME]),
  lime: (code) => (isAlpha(code) ? [LIME, DARK_TEXT, DARK_TEXT] : [isLightF(code) ? GRAPHITE : DARK, LIGHT, LIME]),
  retro: (code) => {
    const text = hex('#3a3630')
    if (code === 'Escape') return [hex('#e8622c'), hex('#fff1e4'), text]
    return [isAlpha(code) ? hex('#d9ccb0') : hex('#8f8a80'), text, text]
  },
}

// Свет сцены под каждый набор
export const MOODS = {
  stock: { key: hex('#fffaf2'), rim: hex('#e4ecf7'), glow: hex('#fff2dc'), bg: [hex('#101113'), hex('#101113')] },
  graphite: { key: hex('#fff8f0'), rim: hex('#dbe9ff'), glow: LIME.clone(), bg: [hex('#101113'), hex('#101113')] },
  lime: { key: hex('#f2ffd2'), rim: hex('#b9ff5a'), glow: LIME.clone(), bg: [hex('#12150c'), hex('#1a2210')] },
  retro: { key: hex('#ffd9a8'), rim: hex('#ff9a5c'), glow: hex('#ffb066'), bg: [hex('#211a13'), hex('#16120f')] },
}
