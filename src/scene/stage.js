import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Keyboard } from './keyboard.js'
import { MOODS } from './palettes.js'
import { createStudio } from './studio.js'

const RATIO = 1512 / 945 // кадр, под который поставлены ракурсы
const base = import.meta.env.BASE_URL
const { degToRad, damp } = THREE.MathUtils

function createFloor() {
  // стол: пятно света, которое растворяется в фоне страницы
  const material = new THREE.MeshStandardMaterial({ color: 0x34373c, roughness: 0.7, metalness: 0.1, transparent: true, opacity: 0, depthWrite: false })
  material.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec2 vFloor;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor=position.xy;')
    s.fragmentShader = `varying vec2 vFloor;\nfloat grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat r=length(vFloor*vec2(.8,1.25)); diffuseColor.a*=1.-smoothstep(18.,58.,r); diffuseColor.rgb*=.94+.12*grain(floor(vFloor*26.));')
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(170, 130), material)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  floor.renderOrder = -1
  return floor
}

// На телефоне высота окна прыгает вместе с панелью браузера, поэтому меряем устойчивые величины
function measure() {
  const probe = document.createElement('i')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden'
  document.body.append(probe)
  const read = (h) => { probe.style.height = h; return probe.getBoundingClientRect().height || innerHeight }
  const out = { full: read('100lvh'), safe: read('100svh') }
  probe.remove()
  return out
}

export async function createStage(canvas, { calm, mobile, onProgress }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  RectAreaLightUniformsLib.init()

  const [gltf, pcb] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}models/klak-promo.glb`, (e) => onProgress?.(e.loaded / 1320000)),
    new THREE.TextureLoader().loadAsync(`${base}textures/pcb.webp`),
  ])

  const scene = new THREE.Scene()
  scene.environment = createStudio(renderer)
  const camera = new THREE.PerspectiveCamera(24, RATIO, 0.1, 400)
  const board = new Keyboard(gltf, { pcb })
  board.calm = calm
  board.group.rotation.order = 'YXZ'
  scene.add(board.group, board.solo)

  const key = new THREE.SpotLight(0xffffff, 0, 0, 0.5, 0.7, 0)
  key.position.set(-26, 46, 16)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 20
  key.shadow.camera.far = 110
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.03
  key.shadow.radius = 4
  const rim = new THREE.DirectionalLight(0xffffff, 0)
  rim.position.set(34, 18, -26)
  const strip = new THREE.RectAreaLight(0xf4f8ff, 0, 5, 54)
  const floor = createFloor()
  scene.add(key, key.target, rim, strip, floor)

  const mood = { key: MOODS.stock.key.clone(), rim: MOODS.stock.rim.clone(), glow: MOODS.stock.glow.clone(), a: MOODS.stock.bg[0].clone(), b: MOODS.stock.bg[1].clone() }
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const size = { w: 1, h: 1, safe: 1, dpr: 1 }
  const offset = { x: 0, y: 0 }

  function resize() {
    const { full, safe } = measure()
    size.w = window.innerWidth
    size.h = mobile ? full : window.innerHeight
    size.safe = mobile ? safe : size.h // видимая высота без панелей браузера
    size.dpr = Math.min(window.devicePixelRatio || 1, size.cap || (mobile ? 2.25 : 1.75))
    renderer.setPixelRatio(size.dpr)
    renderer.setSize(size.w, size.h, false)
  }

  const SHOW = 34 // расстояние от камеры до показанного свитча
  const show = new THREE.Matrix4()
  const local = new THREE.Matrix4()
  const showPos = new THREE.Vector3()
  const showQ = new THREE.Quaternion()
  const showS = new THREE.Vector3()
  const showEuler = new THREE.Euler()
  const target = new THREE.Vector3()
  const normal = new THREE.Vector3()
  function applyCamera(s) {
    const { w, h } = size
    const aspect = w / h
    const tanX = 18 / s.lens
    const tanY = tanX / RATIO
    const roomy = mobile ? Math.max(1, w / (size.safe * 0.56)) : 1 // планшет и короткий телефон: модель меньше, чтобы не закрыть текст
    const fitted = aspect >= RATIO ? tanY : (tanX / aspect) * roomy // кадр 1512×945 всегда помещается целиком
    camera.fov = THREE.MathUtils.radToDeg(Math.atan(fitted) * 2)
    camera.aspect = aspect
    const unit = Math.min(w, h * RATIO)
    offset.x = s.shiftX * unit
    offset.y = -s.shiftY * unit + h / 2 - s.cy * size.safe // cy: где по высоте экрана стоит центр кадра
    camera.setViewOffset(w, h, offset.x, offset.y, w, h)
    target.set(s.tx, s.ty, s.tz)
    const az = degToRad(s.az)
    const el = degToRad(s.el)
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(s.dist).add(target)
    camera.near = Math.max(0.05, s.dist * 0.10)
    camera.far = s.dist + 160
    camera.up.set(Math.sin(degToRad(s.roll)), Math.cos(degToRad(s.roll)), 0)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
  }

  function mix(color, to, dt) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 4.5)
    const d = Math.abs(color.r - to.r) + Math.abs(color.g - to.g) + Math.abs(color.b - to.b)
    if (d < 0.002) { color.copy(to); return false }
    color.lerp(to, k)
    return true
  }

  // Рисует кадр по состоянию истории. Возвращает true, если нужен ещё кадр
  function frame(s, t, dt) {
    let busy = false
    if (!calm) {
      const nx = damp(pointer.x, pointer.tx, 5, dt)
      const ny = damp(pointer.y, pointer.ty, 5, dt)
      if (Math.abs(nx - pointer.tx) + Math.abs(ny - pointer.ty) > 0.0015) busy = true
      pointer.x = nx
      pointer.y = ny
    }
    const g = board.group
    g.position.set(s.bx, s.by, s.bz)
    g.rotation.set(degToRad(s.rx) + pointer.y * 0.10 * s.follow, degToRad(s.ry) + pointer.x * 0.16 * s.follow, degToRad(s.rz))
    applyCamera(s)

    const m = MOODS[board.set]
    ;[[mood.key, m.key], [mood.rim, m.rim], [mood.glow, m.glow], [mood.a, m.bg[0]], [mood.b, m.bg[1]]].forEach(([a, b]) => { if (mix(a, b, dt)) busy = true })
    key.color.copy(mood.key)
    rim.color.copy(mood.rim)
    key.intensity = s.keyI
    rim.intensity = s.rimI
    scene.environmentIntensity = s.envI
    scene.environmentRotation.y = degToRad(s.envR)
    strip.intensity = s.stripI
    strip.position.set(s.stripX, 20, 4)
    strip.lookAt(s.stripX * 0.55, 0, 0)
    key.target.position.set(s.bx, 0, s.bz)
    key.position.set(s.bx - 26, 46, s.bz + 16)
    board.uniforms.uGlow.value = s.glow
    board.uniforms.uGlowColor.value.copy(mood.glow)
    floor.material.opacity = s.floor
    floor.visible = s.floor > 0.002

    // место показа свитча: перед камерой, немного сверху и вполоборота
    camera.updateMatrixWorld()
    const high = 2 * SHOW * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) // высота кадра на этом расстоянии
    showEuler.set(degToRad(s.showX), degToRad(s.showY) + pointer.x * 0.12, 0)
    const wide = (high * size.w) / size.h
    const scale = Math.min((high * 0.70) / 1.95, (wide * (mobile ? 0.86 : 0.9)) / 2.35, (((high * size.safe) / size.h) * 0.37) / 1.7 + (mobile ? 0 : 99))
    const x = size.w / 2 + s.showDx * size.h
    const y = s.showCy * size.safe
    local.compose(showPos.set(((x - size.w / 2 + offset.x) / size.h) * high, -((y - size.h / 2 + offset.y) / size.h) * high, -SHOW), showQ.setFromEuler(showEuler), showS.setScalar(scale))
    s.show = show.multiplyMatrices(camera.matrixWorld, local)
    if (board.update(s, t, dt)) busy = true
    normal.set(0, 0, 1).transformDirection(board.solo.matrixWorld).transformDirection(camera.matrixWorldInverse)
    board.uniforms.uCutNormal.value.copy(normal)
    renderer.render(scene, camera)
    return busy
  }

  const caster = new THREE.Raycaster()
  const inverse = new THREE.Matrix4()
  const ndc = new THREE.Vector2()
  function pick(x, y) {
    ndc.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2)
    caster.setFromCamera(ndc, camera)
    return board.pick(caster.ray.clone().applyMatrix4(inverse.copy(board.group.matrixWorld).invert()))
  }

  resize()
  return { board, camera, frame, mood, pick, pointer, renderer, resize, scene, size }
}

// Ракурс через углы: удобнее для узкого экрана
export function orbit({ to = [0, 1, 0], az, el, dist, lens, cy }) {
  return { tx: to[0], ty: to[1], tz: to[2], az, el, dist, lens, shiftX: 0, shiftY: 0, roll: 0, cy }
}

// Перевод ракурса из Blender (ось Z вверх) в состояние камеры
export function shot({ pos, to, lens, shift = [0, 0], roll = 0 }) {
  const d = [pos[0] - to[0], pos[2] - to[2], -(pos[1] - to[1])]
  const dist = Math.hypot(...d)
  return { tx: to[0], ty: to[2], tz: -to[1], dist, az: (Math.atan2(d[0], d[2]) * 180) / Math.PI, el: (Math.asin(d[1] / dist) * 180) / Math.PI, lens, shiftX: shift[0], shiftY: shift[1], roll, cy: 0.5 }
}
