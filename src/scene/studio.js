import * as THREE from 'three'

// Студия из светящихся панелей: даёт мягкие блики на металле и пластике
const PANELS = [
  { pos: [4, 34, -14], size: [46, 14], color: 0xffffff, power: 5 },
  { pos: [-38, 22, 12], size: [12, 26], color: 0xfff6ec, power: 9 },
  { pos: [6, 8, 46], size: [44, 6], color: 0xffffff, power: 2.6 },
  { pos: [58, 22, -26], size: [8, 36], color: 0xdcecff, power: 15 },
  { pos: [-20, 16, -48], size: [30, 5], color: 0xffffff, power: 6 },
]

export function createStudio(renderer) {
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x2a2d32)
  PANELS.forEach(({ pos, size, color, power }) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    panel.position.set(...pos)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  })
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(room, 0.025)
  generator.dispose()
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
  return target.texture
}
