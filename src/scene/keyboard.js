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
      uKeys: { value: null }, uGlow: { value: 0 }, uGlowColor: { value: MOODS.stock.glow.clone() }, uOpen: { value: 0 },
      uCutNormal: { value: new THREE.Vector3(0, 0, 1) },
    }
    const nodes = {}
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => { if (o.userData.name) nodes[o.userData.name] = o }) // загрузчик меняет повторы в name, исходное имя лежит в userData
    this.nodes = nodes
    this.layers = Object.fromEntries(['switches', 'plate', 'pcb', 'body', 'cable'].map((n) => { const g = new THREE.Group(); g.name = `Layer_${n}`; this.group.add(g); return [n, g] }))
    this.buildKeys()
    this.buildBody(textures)
    this.buildSwitches()
    this.set = 'stock'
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
      const colors = PALETTES.stock(code).map((c) => c.clone())
      const key = {
        code, index, origin, size: new THREE.Vector3(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z),
        press: 0, vel: 0, target: 0, hop: 0, colors, from: null, to: null, at: 0,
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
  cuttable(params, section, glow = 0) {
    const cutColor = { value: new THREE.Color(section) }
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, clippingPlanes: [this.cutPlane], ...params })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms, { uCutColor: cutColor })
      s.fragmentShader = `uniform vec3 uCutNormal; uniform vec3 uCutColor; uniform float uGlow; uniform vec3 uGlowColor;\n${s.fragmentShader}`
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb=uCutColor;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(!gl_FrontFacing) roughnessFactor=.5;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(!gl_FrontFacing) metalnessFactor=0.;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing) normal=uCutNormal;')
        .replace('#include <emissivemap_fragment>', `if(gl_FrontFacing) totalEmissiveRadiance+=uGlowColor*uGlow*${glow.toFixed(2)}; else totalEmissiveRadiance+=uCutColor*.55;`)
    }
    m.alphaToCoverage = true // ровный край среза без лесенки
    m.userData.cutColor = cutColor.value
    m.customProgramCacheKey = () => `cut${glow}${params.map ? 'm' : ''}`
    return m
  }

  buildBody(textures) {
    const { layers } = this
    const std = (o) => new THREE.MeshStandardMaterial(o)
    const alu = std({ color: new THREE.Color().setRGB(0.52, 0.51, 0.485), metalness: 1, roughness: 0.4 })
    const dark = std({ color: 0x17181a, roughness: 0.55 })
    const copper = std({ color: 0xd99058, metalness: 1, roughness: 0.3 })
    const solder = std({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 })
    this.materials = { alu, dark, copper, solder }
    const add = (layer, name, material, shadow = true) => {
      const node = this.nodes[name]
      const list = node.isMesh ? [node] : node.children.filter((c) => c.isMesh)
      list.forEach((n) => {
        const matrix = node.isMesh ? n.matrix : new THREE.Matrix4().multiplyMatrices(node.matrix, n.matrix)
        const m = new THREE.Mesh(n.geometry, material)
        m.applyMatrix4(matrix)
        m.castShadow = m.receiveShadow = shadow
        layer.add(m)
      })
    }
    add(layers.body, 'Case', alu)
    add(layers.body, 'Battery', std({ color: 0x3a3e44, metalness: 0.7, roughness: 0.42 }))
    add(layers.body, 'Battery_Print', std({ color: 0xaeb4ae, roughness: 0.6 }), false)
    // пластина светится под клавишами цветом набора
    const plate = std({ color: 0x3c3f44, metalness: 0.85, roughness: 0.46 })
    plate.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.fragmentShader = `uniform float uGlow; uniform vec3 uGlowColor;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uGlowColor*uGlow*.5;')
    }
    add(layers.plate, 'Plate', plate)
    add(layers.plate, 'Encoder', solder)
    textures.pcb.colorSpace = THREE.SRGBColorSpace
    textures.pcb.flipY = false
    textures.pcb.anisotropy = 8
    this.pcbMap = textures.pcb
    add(layers.pcb, 'PCB', std({ map: textures.pcb, roughness: 0.42, metalness: 0.05 }))
    add(layers.pcb, 'PCB_Parts', solder)
    // крутилка вращается вокруг своей оси
    this.knob = new THREE.Group()
    const axis = new THREE.Vector3().setFromMatrixPosition(this.nodes.Knob.matrix)
    this.knob.position.set(axis.x, 0, axis.z)
    this.knobHome = this.knob.position.clone()
    add(this.knob, 'Knob', alu)
    add(this.knob, 'Knob_Mark', std({ color: '#c8ff3d', roughness: 0.4 }), false)
    this.knob.children.forEach((m) => m.position.sub(this.knobHome))
    this.group.add(this.knob)
    add(layers.cable, 'Cable', std({ color: 0x2a2c2f, roughness: 0.7 }))
    add(layers.cable, 'Cable_Plug', dark)
  }

  buildSwitches() {
    const { layers, nodes } = this
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.38 })
    const at = (code) => { const k = this.byCode[code].origin; return new THREE.Vector3(k.x, -0.2, k.z) }
    const parts = (name) => (nodes[name].isMesh ? [nodes[name]] : nodes[name].children.filter((c) => c.isMesh))
    const geo = (name, origin) => mergeGeometries(parts(name).map((n) => {
      n.updateMatrix()
      const matrix = nodes[name].isMesh ? n.matrix.clone() : new THREE.Matrix4().multiplyMatrices(nodes[name].matrix, n.matrix)
      return bake({ geometry: n.geometry, matrix, updateMatrix() {} }, origin)
    }))
    const instanced = (geometry, material, points) => {
      const mesh = new THREE.InstancedMesh(geometry, material, points.length)
      points.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().setPosition(p)))
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      layers.switches.add(mesh)
      return mesh
    }
    const home = at('KeyK')
    const others = this.keys.filter((k) => k.code !== 'KeyK').map((k) => at(k.code))
    const housing = geo('Switch_KeyK', home)
    instanced(housing, housingMat, others)
    const middle = (g) => { g.computeBoundingBox(); const m = g.boundingBox.getCenter(new THREE.Vector3()); return new THREE.Vector3(m.x, -0.2, m.z) }
    const stabNames = Object.keys(nodes).filter((n) => /^Stab_\d+$/.test(n)).sort()
    const stab = geo(stabNames[0], new THREE.Vector3())
    const first = middle(stab)
    stab.translate(-first.x, -first.y, -first.z)
    instanced(stab, housingMat, stabNames.map((n) => middle(geo(n, new THREE.Vector3()))))

    // Свитч K живёт отдельно: выходит из клавиатуры к зрителю и раскрывается
    this.solo = new THREE.Group()
    this.home = home
    const std = (o) => new THREE.MeshStandardMaterial(o)
    const part = (name, material, parent = this.solo) => {
      const m = new THREE.Mesh(geo(name, home), material)
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      parent.add(m)
      return m
    }
    // корпус свитча: тёмный низ и дымчатый верх, у каждой детали свой цвет среза
    part('SW_Base', this.cuttable({ color: 0x24272b, roughness: 0.46 }, '#5b626b'))
    part('SW_Top', this.cuttable({ color: 0x6d747c, roughness: 0.3 }, '#a3abb4'))
    this.stemMaterial = std({ color: '#c8ff3d', roughness: 0.4 })
    this.stemCut = this.cuttable({ color: '#c8ff3d', roughness: 0.34 }, '#c8ff3d')
    part('SW_Logo', this.stemMaterial)
    this.stems = Object.fromEntries(['linear', 'tactile', 'clicky'].map((k) => [k, {
      all: instanced(geo(`Stem_${k}`, home), this.stemMaterial, others),
      one: part(`SW_Stem_${k}`, this.stemCut),
    }]))
    // детали с деформацией: пружина сжимается, вилка контакта пружинит
    this.cutParts = new THREE.Group()
    this.cutParts.position.copy(home).multiplyScalar(-1)
    this.solo.add(this.cutParts)
    const gold = std({ color: 0xf0b765, metalness: 0.85, roughness: 0.28, emissive: 0xb87a2c, emissiveIntensity: 0.22 })
    const morph = (name, material) => {
      const n = nodes[name]
      const m = new THREE.Mesh(n.geometry, material)
      m.applyMatrix4(n.matrix)
      m.morphTargetInfluences = [0]
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      this.cutParts.add(m)
      return m
    }
    this.mech = {
      spring: morph('SW_Spring', std({ color: 0xd4d2ca, metalness: 1, roughness: 0.2 })),
      moving: morph('SW_Contact_Moving', gold),
      jacket: part('SW_Jacket', this.cuttable({ color: 0xe4eaf0, roughness: 0.34 }, '#c9d2da')),
    }
    this.mech.moving.material.side = THREE.DoubleSide
    part('SW_Contact_Fixed', gold)
    part('SW_Pins', gold)
    // пластина и плата, в которые свитч защёлкивается без пайки
    this.seat = new THREE.Group()
    this.solo.add(this.seat)
    part('SW_Plate', this.cuttable({ color: 0x585d64, metalness: 0.8, roughness: 0.42 }, '#8d949c'), this.seat)
    const board = this.cuttable({ map: this.pcbMap, roughness: 0.42 }, '#2c3a34')
    const slab = nodes.SW_PCB
    const slabMesh = new THREE.Mesh(slab.geometry, board)
    slabMesh.applyMatrix4(slab.matrix)
    slabMesh.position.sub(home)
    slabMesh.castShadow = slabMesh.receiveShadow = true
    this.seat.add(slabMesh)
    part('SW_Socket', this.cuttable({ color: 0x15171a, roughness: 0.45 }, '#3d434a'), this.seat)
    part('SW_Pads', this.materials.solder, this.seat)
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
      // подъём ровной волной слева направо: у ряда один ритм, никакого разброса
      const delay = 0.42 * ((k.origin.x + 16.5) / 33) + 0.10 * ((k.origin.z + 6) / 12)
      const a = clamp((s.burst - delay) / 0.48, 0, 1)
      const over = 1 + 1.9 * Math.pow(a - 1, 3) + 0.9 * Math.pow(a - 1, 2) // подъём с мягким отскоком
      const wave = s.shock > 0 && s.shock < 1 ? Math.max(0, 1 - Math.abs(Math.hypot(k.origin.x - enter.x, k.origin.z - enter.z) - s.shock * 34) / 4.5) : 0
      const intro = s.intro ? s.intro(k) : 0
      const down = clamp(Math.max(k.press, s.pressAll, intro), -0.12, 1)
      const y = over * s.capsY + (k.hop + wave * wave) * 0.8 - down * TRAVEL * (1 - clamp(a * 3, 0, 1))
      p.set(k.origin.x, k.origin.y + y, k.origin.z)
      e.set((k.hop + wave) * 0.22 + Math.sin(a * Math.PI) * 0.10, 0, 0)
      m.compose(p, q.setFromEuler(e), one)
      const o = k.index * TEXELS * 4
      m.toArray(this.data, o)
      k.colors.forEach((c, i) => c.toArray(this.data, o + 16 + i * 4))
      this.data[o + 19] = y
      k.y = y
    })
    this.tex.needsUpdate = true
    this.knob.position.y = this.knobHome.y + s.capsY * clamp(s.burst * 1.1 - 0.05, 0, 1)
    this.knob.rotation.y = s.knob

    const L = this.layers
    L.switches.position.y = s.swY
    L.plate.position.y = s.plateY
    L.pcb.position.y = s.pcbY
    L.body.position.y = s.bodyY
    L.cable.visible = s.cable > 0.001
    L.cable.position.z = -(1 - s.cable) * 26

    // штоки видны, только когда кейкапы подняты
    const open = s.burst > 0.02
    Object.entries(this.stems).forEach(([k, { all, one }]) => { all.visible = k === this.kind && open; one.visible = k === this.kind && (open || s.solo > 0) })
    this.stemCut.color.copy(this.stemMaterial.color)
    this.stemCut.userData.cutColor.copy(this.stemMaterial.color).multiplyScalar(0.62)
    if (this.stemTarget && !this.stemMaterial.color.equals(this.stemTarget)) {
      this.stemMaterial.color.lerp(this.stemTarget, 1 - Math.exp(-dt * 9))
      if (Math.abs(this.stemMaterial.color.r - this.stemTarget.r) + Math.abs(this.stemMaterial.color.g - this.stemTarget.g) + Math.abs(this.stemMaterial.color.b - this.stemTarget.b) < 0.004) this.stemMaterial.color.copy(this.stemTarget)
      else busy = true
    }
    const stroke = s.stroke
    this.stems[this.kind].one.position.y = -stroke * 0.4
    this.cutParts.visible = s.solo > 0.02
    this.seat.visible = s.seat > 0.001
    this.seat.position.y = -(1 - s.seat) * 2.6
    this.mech.spring.morphTargetInfluences[0] = stroke
    this.mech.moving.morphTargetInfluences[0] = clamp((stroke - 0.36) / 0.16, 0, 1) // вилка замыкается у точки срабатывания
    // у кликающего свитча муфта ждёт и резко догоняет шток: так рождается щелчок
    this.mech.jacket.position.y = -(stroke < 0.53 ? stroke * 0.14 : lerp(0.074, stroke * 0.4, clamp((stroke - 0.53) / 0.04, 0, 1)))

    this.group.updateMatrixWorld()
    this.placeSolo(s)
    return busy
  }

  // Свитч K: 0 стоит в гнезде, 1 перед зрителем. show: матрица показа, её задаёт камера
  placeSolo(s) {
    const { solo } = this
    this.tmp ||= { a: new THREE.Matrix4(), p0: new THREE.Vector3(), q0: new THREE.Quaternion(), s0: new THREE.Vector3(), p1: new THREE.Vector3(), q1: new THREE.Quaternion(), s1: new THREE.Vector3(), turn: new THREE.Quaternion(), point: new THREE.Vector3() }
    const t = this.tmp
    t.a.makeTranslation(this.home.x, this.home.y + s.swY, this.home.z).premultiply(this.group.matrixWorld).decompose(t.p0, t.q0, t.s0)
    s.show.decompose(t.p1, t.q1, t.s1)
    const k = s.solo
    solo.position.lerpVectors(t.p0, t.p1, k)
    solo.quaternion.slerpQuaternions(t.q0, t.q1, k).multiply(t.turn.setFromAxisAngle(UP, (1 - k) * k * 4 * Math.PI * 0.5))
    solo.scale.setScalar(Math.exp(lerp(Math.log(t.s0.x), Math.log(t.s1.x), k)))
    solo.updateMatrixWorld()
    // плоскость среза проходит через свитч спереди к середине
    const z = s.cut > 0.001 ? lerp(0.95, 0, s.cut) : 1000
    this.cutPlane.normal.set(0, 0, -1).transformDirection(solo.matrixWorld)
    this.cutPlane.setFromNormalAndCoplanarPoint(this.cutPlane.normal, t.point.set(0, 0, z).applyMatrix4(solo.matrixWorld))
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
