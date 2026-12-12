// shrink the Blender export without touching the node tree the animation code relies on
import { NodeIO, Logger } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { weld, simplify, quantize, reorder, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read('build/world.glb'); doc.setLogger(new Logger(Logger.Verbosity.ERROR))
// colours as 8 bit so identical corners can be welded
await doc.transform(quantize({ pattern: /^(NORMAL|COLOR)(_\d+)?$/, quantizeNormal: 8, quantizeColor: 8 }), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.0012 }), prune(), reorder({ encoder: MeshoptEncoder }))
// snap corners to a 1/512 grid: nobody can see it and the numbers pack far better
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'); a.setArray(a.getArray().map(v => Math.round(v * 512) / 512)) }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
await io.write('../3-best/world.glb', doc)
let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) t += p.getIndices().getCount() / 3
console.log('triangles', t, doc.getRoot().listNodes().map(n => n.getName()).join(' '))
// a lighter copy for phones
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.015 }), prune(), reorder({ encoder: MeshoptEncoder }))
await io.write('../3-best/world-small.glb', doc)
t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) t += p.getIndices().getCount() / 3
console.log('phone triangles', t)
