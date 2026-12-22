import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MOODS, PALETTES } from './palettes.js'

export const TRAVEL = 0.38 // 3,8 мм в единицах сцены
const TEXELS = 7 // на клавишу: матрица (4) и три цвета
const clamp = THREE.MathUtils.clamp
const lerp = THREE.MathUtils.lerp
const UP = new THREE.Vector3(0, 1, 0)

// Сетка с учётом сжатия: координаты становятся обычными, начало в точке origin
function bake(node, origin = null) {
  const g = new THREE.BufferGeometry()
  const src = node.geometry
  const pos = src.attributes.position
  const nor = src.attributes.normal
  const p = new Float32Array(pos.count * 3)
  const n = new Float32Array(pos.count * 3)
  const v = new THREE.Vector3()
  node.updateMatrix()
  const nm = new THREE.Matrix3().getNormalMatrix(node.matrix)
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).applyMatrix4(node.matrix)
    if (origin) v.sub(origin)
    v.toArray(p, i * 3)
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray(n, i * 3)
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3))
  g.setIndex(src.index)
  return g
}

export class Keyboard {
  constructor(gltf, textures) {
    this.group = new THREE.Group()
    this.cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000)
    this.uniforms = {
      uKeys: { value: null }, uGlow: { value: 0 }, uGlowColor: { value: MOODS.graphite.glow.clone() }, uOpen: { value: 0 },
      uCutNormal: { value: new THREE.Vector3(0, 0, 1) }, uCutColor: { value: new THREE.Color(0.115, 0.128, 0.146) },
    }
    const nodes = {}
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => { if (o.userData.name) nodes[o.userData.name] = o }) // загрузчик меняет повторы в name, исходное имя лежит в userData
    this.nodes = nodes
    this.layers = Object.fromEntries(['switches', 'plate', 'pcb', 'body', 'cable'].map((n) => { const g = new THREE.Group(); g.name = `Layer_${n}`; this.group.add(g); return [n, g] }))
    this.buildKeys()
    this.buildBody(textures)
    this.buildSwitches()
    this.set = 'graphite'
    this.setSwitch('linear', '#c8ff3d')
  }

  // ---------- кейкапы: одна отрисовка, положение и цвет каждой клавиши в текстуре ----------
  buildKeys() {
    const parts = []
    this.keys = []
    this.byCode = {}
    Object.keys(this.nodes).filter((n) => n.startsWith('Key_')).sort().forEach((name) => {
      const node = this.nodes[name]
      const code = name.slice(4)
      const raw = bake(node)
      raw.computeBoundingBox()
      const b = raw.boundingBox
      const origin = new THREE.Vector3((b.min.x + b.max.x) / 2, 0.2, (b.min.z + b.max.z) / 2)
      raw.translate(-origin.x, -origin.y, -origin.z)
      const count = raw.attributes.position.count
      const mask = new Float32Array(count * 2)
      const col = node.geometry.attributes.color
      for (let i = 0; i < count; i += 1) { mask[i * 2] = col.getX(i); mask[i * 2 + 1] = col.getY(i) }
      raw.setAttribute('aMask', new THREE.BufferAttribute(mask, 2))
      const index = this.keys.length
      raw.setAttribute('aKey', new THREE.BufferAttribute(new Float32Array(count).fill(index), 1))
      parts.push(raw)
      const colors = PALETTES.graphite(code).map((c) => c.clone())
      const key = {
        code, index, origin, size: new THREE.Vector3(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z),
        press: 0, vel: 0, target: 0, hop: 0, colors, from: null, to: null, at: 0,
        // постоянная «случайность» клавиши: разлёт одинаков вперёд и назад
        r: [0, 1, 2, 3].map((s) => { const x = Math.sin((index + 1) * (12.9898 + s * 78.233)) * 43758.5453; return x - Math.floor(x) }),
      }
      this.keys.push(key)
      this.byCode[code] = key
    })
    const geometry = mergeGeometries(parts)
    this.data = new Float32Array(TEXELS * this.keys.length * 4)
    this.tex = new THREE.DataTexture(this.data, TEXELS, this.keys.length, THREE.RGBAFormat, THREE.FloatType)
    this.uniforms.uKeys.value = this.tex

    const head = 'attribute float aKey; uniform sampler2D uKeys; mat4 keyMatrix(){ int r=int(aKey+.5); return mat4(texelFetch(uKeys,ivec2(0,r),0),texelFetch(uKeys,ivec2(1,r),0),texelFetch(uKeys,ivec2(2,r),0),texelFetch(uKeys,ivec2(3,r),0)); }\n'
    const patchVertex = (s) => { s.uniforms.uKeys = this.uniforms.uKeys; s.vertexShader = head + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = (keyMatrix()*vec4(position,1.)).xyz;') }
    const material = new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0 })
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      patchVertex(s)
      s.vertexShader = `attribute vec2 aMask; varying vec3 vCap; varying vec3 vLocal;\n${s.vertexShader}`
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mat3(keyMatrix())*normal;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nint kr=int(aKey+.5); vec4 c0=texelFetch(uKeys,ivec2(4,kr),0); vCap=mix(mix(c0.rgb,texelFetch(uKeys,ivec2(5,kr),0).rgb,aMask.x),texelFetch(uKeys,ivec2(6,kr),0).rgb,aMask.y); vLocal=vec3(position.y,c0.a,0.);')
      s.fragmentShader = `varying vec3 vCap; varying vec3 vLocal; uniform float uGlow; uniform vec3 uGlowColor;\n${s.fragmentShader}`
        .replace('#include <color_fragment>', 'float low=1.-smoothstep(0.,.55,vLocal.x); float closed=1.-clamp(vLocal.y*1.4,0.,1.); diffuseColor.rgb=vCap*(1.-.62*low*closed);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uGlowColor*uGlow*closed*low*low*.55;')
    }
    this.caps = new THREE.Mesh(geometry, material)
    this.caps.name = 'Layer_keycaps'
    this.caps.castShadow = this.caps.receiveShadow = true
    this.caps.frustumCulled = false
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    depth.onBeforeCompile = patchVertex
    this.caps.customDepthMaterial = depth
    this.group.add(this.caps)
  }

  // Материал, который красиво режется плоскостью: на месте среза видна сплошная стенка
  cuttable(params, glow = 0) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, clippingPlanes: [this.cutPlane], ...params })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.fragmentShader = `uniform vec3 uCutNormal; uniform vec3 uCutColor; uniform float uGlow; uniform vec3 uGlowColor;\n${s.fragmentShader}`
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb=uCutColor;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(!gl_FrontFacing) roughnessFactor=.62;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(!gl_FrontFacing) metalnessFactor=0.;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing) normal=uCutNormal;')
        .replace('#include <emissivemap_fragment>', `if(gl_FrontFacing) totalEmissiveRadiance+=uGlowColor*uGlow*${glow.toFixed(2)}; else totalEmissiveRadiance+=uCutColor*.62;`)
    }
    m.customProgramCacheKey = () => `cut${glow}${params.map ? 'm' : ''}`
    return m
  }

  buildBody(textures) {
    const { layers } = this
    const alu = this.cuttable({ color: new THREE.Color().setRGB(0.215, 0.234, 0.262), metalness: 1, roughness: 0.42 })
    const polished = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.5, 0.52, 0.55), metalness: 1, roughness: 0.24 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.5 })
    this.lime = new THREE.MeshStandardMaterial({ color: '#c8ff3d', roughness: 0.4, emissive: '#c8ff3d', emissiveIntensity: 0.25 })
    const copper = new THREE.MeshStandardMaterial({ color: 0xd99058, metalness: 1, roughness: 0.3 })
    const solder = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 })
    this.materials = { alu, polished, dark, copper, solder }
    const add = (layer, name, material, shadow = true) => {
      const node = this.nodes[name]
      const list = node.isMesh ? [node] : node.children.filter((c) => c.isMesh)
      list.forEach((n) => {
        const matrix = node.isMesh ? n.matrix : new THREE.Matrix4().multiplyMatrices(node.matrix, n.matrix)
        const m = new THREE.Mesh(n.geometry, material || n.material)
        m.applyMatrix4(matrix)
        m.name = n.name
        m.castShadow = m.receiveShadow = shadow
        layer.add(m)
      })
    }
    add(layers.body, 'Case_Top', alu)
    add(layers.body, 'Case_Bottom', alu)
    add(layers.body, 'Case_Seam', this.cuttable({ color: '#c8ff3d', roughness: 0.4, emissive: '#c8ff3d', emissiveIntensity: 0.22 }))
    add(layers.body, 'Case_Logo', new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.6 }), false)
    ;[1, 2, 3, 4].forEach((i) => add(layers.body, `Case_Foot_${i}`, dark))
    add(layers.body, 'Battery', this.cuttable({ color: 0x3a3e44, metalness: 0.7, roughness: 0.42 }))
    add(layers.body, 'Battery_Print', new THREE.MeshStandardMaterial({ color: 0xaeb4ae, roughness: 0.6 }), false)
    this.plateMaterial = this.cuttable({ color: 0x33373d, metalness: 0.85, roughness: 0.46 }, 0.5)
    add(layers.plate, 'Plate', this.plateMaterial)
    add(layers.plate, 'Encoder', solder)
    textures.pcb.colorSpace = THREE.SRGBColorSpace
    textures.pcb.flipY = false
    textures.pcb.anisotropy = 8
    add(layers.pcb, 'PCB', this.cuttable({ map: textures.pcb, roughness: 0.42, metalness: 0.05 }))
    add(layers.pcb, 'PCB_Parts', solder)
    this.knob = new THREE.Group()
    add(this.knob, 'Knob', polished)
    add(this.knob, 'Knob_Ring', this.lime)
    add(this.knob, 'Knob_Mark', dark, false)
    this.group.add(this.knob)
    add(layers.cable, 'Cable', new THREE.MeshStandardMaterial({ color: '#c8ff3d', roughness: 0.62 }))
    add(layers.cable, 'Cable_Plug', dark)
  }

  buildSwitches() {
    const { layers, nodes } = this
    const housingMat = this.cuttable({ color: 0x2b3036, roughness: 0.38 }, 0.04)
    const at = (code) => { const k = this.byCode[code].origin; return new THREE.Vector3(k.x, -0.2, k.z) }
    this.rest = new THREE.Group() // все свитчи, кроме K: перед разрезом они вылетают из гнёзд
    layers.switches.add(this.rest)
    const instanced = (geometry, material, points, parent = this.rest) => {
      const mesh = new THREE.InstancedMesh(geometry, material, points.length)
      points.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().setPosition(p)))
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      parent.add(mesh)
      return mesh
    }
    const parts = (name) => (nodes[name].isMesh ? [nodes[name]] : nodes[name].children.filter((c) => c.isMesh))
    const geo = (name, origin) => mergeGeometries(parts(name).map((n) => {
      n.updateMatrix()
      const holder = { geometry: n.geometry, matrix: nodes[name].isMesh ? n.matrix.clone() : new THREE.Matrix4().multiplyMatrices(nodes[name].matrix, n.matrix), updateMatrix() {} }
      const g = bake(holder, origin)
      return g
    }))
    const others = this.keys.filter((k) => k.code !== 'KeyK').map((k) => at(k.code))
    const housing = geo('Switch_KeyK', at('KeyK'))
    instanced(housing, housingMat, others)
    instanced(housing, housingMat, [at('KeyK')], layers.switches)
    const stabs = Object.keys(nodes).filter((n) => /^Stab_\d+$/.test(n)).map((n) => new THREE.Vector3().setFromMatrixPosition(nodes[n].matrix))
    const box = geo('Stab_01', new THREE.Vector3())
    box.computeBoundingBox()
    const c = box.boundingBox.getCenter(new THREE.Vector3())
    const first = new THREE.Vector3(c.x, -0.2, c.z)
    box.translate(-first.x, -first.y, -first.z)
    const stabSpots = stabs.map((_, i) => { const g = geo(`Stab_${String(i + 1).padStart(2, '0')}`, new THREE.Vector3()); g.computeBoundingBox(); const m = g.boundingBox.getCenter(new THREE.Vector3()); return new THREE.Vector3(m.x, -0.2, m.z) })
    instanced(box, housingMat, stabSpots)

    this.stemMaterial = new THREE.MeshStandardMaterial({ color: '#c8ff3d', roughness: 0.4 })
    this.stems = Object.fromEntries(['linear', 'tactile', 'clicky'].map((k) => [k, (() => { const g = geo(`Stem_${k}`, at('KeyK')); return { all: instanced(g, this.stemMaterial, others), one: instanced(g, this.stemMaterial, [at('KeyK')], layers.switches) } })()]))
    this.home = at('KeyK')

    // рабочий механизм свитча K: пружина, контакты, муфта
    this.cutParts = new THREE.Group()
    layers.switches.add(this.cutParts)
    const jacket = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.35 })
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9c6bc, metalness: 1, roughness: 0.26 })
    const mech = () => {
      const g = new THREE.Group()
      const make = (name, material) => { const n = nodes[name]; const m = new THREE.Mesh(n.geometry, material); m.applyMatrix4(n.matrix); m.morphTargetInfluences = n.morphTargetInfluences ? [0] : undefined; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m }
      const out = { spring: make('Switch_Spring', steel), moving: make('Contact_Moving', this.materials.copper), jacket: make('Stem_ClickJacket', jacket) }
      make('Contact_Fixed', this.materials.copper)
      make('Switch_Pins', this.materials.copper)
      out.jacketY = out.jacket.position.y
      this.cutParts.add(g)
      return out
    }
    this.mech = mech()
  }

  setSwitch(kind, color) {
    this.kind = kind
    this.stemTarget = new THREE.Color(color)
    this.mech.jacket.visible = kind === 'clicky'
  }

  // Волна перекраски от выбранной клавиши
  recolor(name, now, origin = 'Enter', instant = false) {
    if (this.set === name) return
    this.set = name
    this.mood = MOODS[name]
    const o = this.byCode[origin].origin
    this.keys.forEach((k) => {
      const to = PALETTES[name](k.code)
      if (instant) { k.colors.forEach((c, i) => c.copy(to[i])); k.to = null; return }
      k.from = k.colors.map((c) => c.clone())
      k.to = to
      k.at = now + Math.hypot(k.origin.x - o.x, (k.origin.z - o.z) * 1.3) / 34
    })
  }

  down(code) { const k = this.byCode[code]; if (k) { k.target = 1; k.vel = Math.max(k.vel, 14) } return k }
  up(code) { const k = this.byCode[code]; if (k) k.target = 0; return k }
  releaseAll() { this.keys.forEach((k) => { k.target = 0 }) }

  // s: состояние истории, t и dt: время в секундах. Возвращает true, пока что-то движется само
  update(s, t, dt) {
    let busy = false
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const enter = this.byCode.Enter.origin
    this.keys.forEach((k) => {
      // пружина клавиши
      const steps = Math.max(1, Math.ceil(dt / 0.008))
      const h = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const f = (k.target - k.press) * 1500 - k.vel * 46
        k.vel += f * h
        k.press += k.vel * h
        if (k.press > 1) { k.press = 1; k.vel *= -0.15 }
      }
      if (Math.abs(k.target - k.press) > 0.001 || Math.abs(k.vel) > 0.02) busy = true
      else { k.press = k.target; k.vel = 0 }
      // перекраска
      k.hop = 0
      if (k.to) {
        const a = clamp((t - k.at) / 0.42, 0, 1)
        const ease = a * a * (3 - 2 * a)
        k.colors.forEach((c, i) => c.lerpColors(k.from[i], k.to[i], clamp(ease * 1.6 - 0.3, 0, 1)))
        k.hop = Math.sin(a * Math.PI) * (this.calm ? 0 : 1)
        if (a >= 1) k.to = null
        else busy = true
      }
      // разлёт: у каждой клавиши своя задержка, но одно общее число s.burst
      const delay = 0.32 * (0.5 * k.r[0] + 0.5 * clamp(Math.hypot(k.origin.x - 2.1, k.origin.z) / 17, 0, 1))
      const a = clamp((s.burst - delay) / (1 - 0.32), 0, 1)
      const over = 1 + 2.2 * Math.pow(a - 1, 3) + 1.2 * Math.pow(a - 1, 2) // подлёт с отскоком
      const spin = Math.sin(a * Math.PI) * (this.calm ? 0 : 1)
      const wave = s.shock > 0 && s.shock < 1 ? Math.max(0, 1 - Math.abs(Math.hypot(k.origin.x - enter.x, k.origin.z - enter.z) - s.shock * 34) / 4.5) : 0
      const intro = s.intro ? s.intro(k) : 0
      const down = clamp(Math.max(k.press, s.pressAll, intro), -0.12, 1)
      const fall = clamp((s.away - 0.25 * k.r[1]) / 0.75, 0, 1)
      const y = over * s.capsY + fall * fall * (26 + 10 * k.r[2]) + (k.hop + wave * wave) * 0.95 - down * TRAVEL * (1 - clamp(a * 3, 0, 1))
      p.set(k.origin.x + spin * (k.r[1] - 0.5) * 2.2, k.origin.y + y + spin * k.r[3] * 2.4, k.origin.z + spin * (k.r[2] - 0.5) * 2.2)
      e.set(spin * (k.r[2] - 0.5) * 2.6 + (k.hop + wave) * 0.3 + fall * (k.r[3] - 0.5) * 2, spin * (k.r[3] - 0.5) * 1.4, spin * (k.r[1] - 0.5) * 2.2 + fall * (k.r[0] - 0.5) * 2)
      m.compose(p, q.setFromEuler(e), one)
      const o = k.index * TEXELS * 4
      m.toArray(this.data, o)
      k.colors.forEach((c, i) => c.toArray(this.data, o + 16 + i * 4))
      this.data[o + 19] = y
      k.y = y
    })
    this.tex.needsUpdate = true
    this.caps.visible = s.away < 1
    this.knob.position.y = s.capsY * clamp(s.burst * 1.15, 0, 1) + s.away * 30
    this.knob.visible = s.away < 0.98

    const L = this.layers
    L.switches.position.y = s.swY
    L.plate.position.y = s.plateY
    L.pcb.position.y = s.pcbY
    L.body.position.y = s.bodyY
    L.cable.visible = s.cable > 0.001
    L.cable.position.z = -(1 - s.cable) * 26

    // свитчи видны, только когда кейкапы сняты
    const open = s.burst > 0.02 || s.away > 0
    Object.entries(this.stems).forEach(([k, { all, one }]) => { all.visible = one.visible = k === this.kind && open })
    this.rest.position.y = s.pull * s.pull * 30
    this.rest.visible = s.pull < 0.98
    if (this.stemTarget && !this.stemMaterial.color.equals(this.stemTarget)) {
      this.stemMaterial.color.lerp(this.stemTarget, 1 - Math.exp(-dt * 9))
      if (Math.abs(this.stemMaterial.color.r - this.stemTarget.r) + Math.abs(this.stemMaterial.color.g - this.stemTarget.g) + Math.abs(this.stemMaterial.color.b - this.stemTarget.b) < 0.004) this.stemMaterial.color.copy(this.stemTarget)
      else busy = true
    }
    const stroke = s.stroke
    this.stems[this.kind].one.position.y = -stroke * 0.4
    this.cutParts.visible = s.cut > 0.02
    this.mech.spring.morphTargetInfluences[0] = stroke
    this.mech.moving.morphTargetInfluences[0] = clamp(stroke * 2.1 - 0.15, 0, 1)
    // у кликающего свитча муфта ждёт и резко догоняет шток: так рождается щелчок
    this.mech.jacket.position.y = this.mech.jacketY - (stroke < 0.55 ? stroke * 0.12 : lerp(0.066, stroke * 0.4, clamp((stroke - 0.55) / 0.04, 0, 1)))

    // плоскость среза едет от переднего края к середине ряда K
    this.group.updateMatrixWorld()
    const kz = this.byCode.KeyK.origin.z
    const z = s.cut > 0.001 ? lerp(8.2, kz, s.cut) : 1000
    this.cutPlane.normal.set(0, 0, -1).transformDirection(this.group.matrixWorld)
    this.cutPlane.setFromNormalAndCoplanarPoint(this.cutPlane.normal, new THREE.Vector3(0, 0, z).applyMatrix4(this.group.matrixWorld))
    return busy
  }

  // Какая клавиша под лучом (луч уже в координатах клавиатуры)
  pick(ray) {
    const box = new THREE.Box3()
    const hit = new THREE.Vector3()
    let best = null
    let dist = Infinity
    this.keys.forEach((k) => {
      box.min.set(k.origin.x - k.size.x / 2, k.origin.y, k.origin.z - k.size.z / 2)
      box.max.set(k.origin.x + k.size.x / 2, k.origin.y + k.size.y, k.origin.z + k.size.z / 2)
      if (ray.intersectBox(box, hit)) { const d = hit.distanceTo(ray.origin); if (d < dist) { dist = d; best = k } }
    })
    return best
  }
}
export { UP }
