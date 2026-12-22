// Щелчки свитчей: чистый Web Audio, без файлов. Параметры те же, что в магазине KLAK
const VOICE = {
  linear: { body: 150, bodyGain: 0.5, noise: 1100, noiseGain: 0.22, click: 0 },
  tactile: { body: 210, bodyGain: 0.45, noise: 2300, noiseGain: 0.34, click: 0.05 },
  clicky: { body: 260, bodyGain: 0.3, noise: 4200, noiseGain: 0.3, click: 0.3 },
}

export function createSound() {
  let ctx = null
  let noise = null
  let out = null
  let on = false
  const listeners = new Set()

  function start() {
    if (!ctx) {
      ctx = new AudioContext()
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1
      const limiter = ctx.createDynamicsCompressor()
      out = ctx.createGain()
      out.gain.value = 0.7
      out.connect(limiter).connect(ctx.destination)
    }
    ctx.resume()
  }
  const envelope = (at, gain, length, pan = 0) => {
    const g = ctx.createGain()
    g.gain.setValueAtTime(Math.max(gain, 0.0001), at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + length)
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    g.connect(p).connect(out)
    return g
  }
  const tone = (at, type, f, gain, length, pan) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f, at)
    o.frequency.exponentialRampToValueAtTime(f * 0.6, at + length)
    o.connect(envelope(at, gain, length, pan))
    o.start(at)
    o.stop(at + length)
  }
  const hiss = (at, f, q, gain, length, pan) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = f
    filter.Q.value = q
    s.connect(filter).connect(envelope(at, gain, length, pan))
    s.start(at, Math.random() * 0.2)
    s.stop(at + length)
  }

  return {
    get on() { return on },
    toggle(value = !on) {
      on = value
      if (on) start()
      listeners.forEach((fn) => fn(on))
    },
    onChange(fn) { listeners.add(fn) },
    press(kind, volume = 1, pan = 0, big = 1) {
      if (!on) return
      const v = VOICE[kind]
      const at = ctx.currentTime
      const vary = (0.94 + Math.random() * 0.12) / big
      tone(at, 'sine', v.body * vary, v.bodyGain * volume, 0.09 * big, pan)
      hiss(at, v.noise * vary, 0.9, v.noiseGain * volume, 0.05, pan)
      if (v.click) tone(at, 'square', 3400 * vary, v.click * volume, 0.018, pan)
    },
    release(kind, volume = 0.35, pan = 0) {
      if (!on) return
      const v = VOICE[kind]
      hiss(ctx.currentTime, v.noise * 1.4, 1.2, v.noiseGain * volume, 0.035, pan)
      if (v.click) tone(ctx.currentTime, 'square', 2900, v.click * volume * 0.6, 0.014, pan)
    },
    // корпус встал на стол
    thud() {
      if (!on) return
      const at = ctx.currentTime
      tone(at, 'sine', 92, 0.8, 0.22, 0)
      hiss(at, 420, 0.7, 0.3, 0.12, 0)
      for (let i = 0; i < 7; i += 1) hiss(at + 0.02 + i * 0.012, 2600 + i * 300, 2, 0.07, 0.03, (i - 3) / 5)
    },
  }
}
