// Проверка .glb: каждая клавиша и каждый слой отдельными объектами, размер до 5 МБ
import { statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

const FILE = 'public/models/klak-promo.glb'
await MeshoptDecoder.ready
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(FILE)
const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh())
const names = nodes.map((n) => n.getName())
const by = (p) => names.filter((n) => n.startsWith(p))
const tris = (m) => m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0)
const ok = (label, test, info = '') => { console.log(test ? 'OK  ' : 'НЕТ ', label, info); if (!test) process.exitCode = 1 }

const mb = statSync(FILE).size / 1e6
ok('размер до 5 МБ', mb < 5, `${mb.toFixed(2)} МБ`)
ok('имена не повторяются', new Set(names).size === names.length, `${names.length} объектов`)
ok('клавиши отдельно', by('Key_').length === 82, by('Key_').length)
ok('у каждой клавиши свой свитч', by('Key_').every((n) => names.includes(n.replace('Key_', 'Switch_'))))
ok('свитчи делят одну сетку', new Set(nodes.filter((n) => n.getName().startsWith('Switch_Key')).map((n) => n.getMesh())).size === 1)
for (const n of ['Plate', 'PCB', 'PCB_Parts', 'Encoder', 'Case', 'Battery', 'Knob', 'Cable', 'Cable_Plug', 'Stem_linear', 'Stem_tactile', 'Stem_clicky', 'SW_Base', 'SW_Top', 'SW_Logo', 'SW_Stem_linear', 'SW_Stem_tactile', 'SW_Stem_clicky', 'SW_Jacket', 'SW_Spring', 'SW_Contact_Moving', 'SW_Contact_Fixed', 'SW_Pins', 'SW_Plate', 'SW_PCB', 'SW_Socket', 'SW_Pads']) ok(n, names.includes(n))
ok('пружина сжимается', nodes.find((n) => n.getName() === 'SW_Spring').getMesh().listPrimitives()[0].listTargets().length === 1)
console.log('треугольников в кадре', nodes.reduce((s, n) => s + tris(n.getMesh()), 0), 'в файле', doc.getRoot().listMeshes().reduce((s, m) => s + tris(m), 0))
