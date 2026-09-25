#!/usr/bin/env node
/**
 * Liste les objets d'un fichier GLB/GLTF (sans dépendance) :
 *   npm run glb:inspect public/models/ma-montre.glb
 * Sert à trouver les noms des aiguilles à déclarer dans exterior.glb.hands.
 */
import { readFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) {
  console.error('Usage : npm run glb:inspect <fichier.glb|fichier.gltf>')
  process.exit(1)
}

export function readGltfJson(buf) {
  if (buf.readUInt32LE(0) === 0x46546c67) {
    // en-tête GLB : magic, version, longueur ; premier bloc = JSON
    const len = buf.readUInt32LE(12)
    const type = buf.readUInt32LE(16)
    if (type !== 0x4e4f534a) throw new Error('Premier bloc GLB non JSON')
    return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'))
  }
  return JSON.parse(buf.toString('utf8'))
}

const json = readGltfJson(readFileSync(file))
const nodes = json.nodes ?? []
const meshes = json.meshes ?? []
const roots = (json.scenes?.[json.scene ?? 0]?.nodes ?? nodes.map((_, i) => i)).slice()
const hint = (n) => (/hour|heure/i.test(n) ? '  ← heures ?' : /min/i.test(n) ? '  ← minutes ?' : /sec/i.test(n) ? '  ← secondes ?' : '')

console.log(`${file} — ${nodes.length} objets, ${meshes.length} maillages\n`)
const walk = (i, depth) => {
  const n = nodes[i]
  const name = n.name ?? `(sans nom #${i})`
  const mesh = n.mesh !== undefined ? ` [maillage : ${meshes[n.mesh]?.name ?? n.mesh}]` : ''
  console.log(`${'  '.repeat(depth)}${name}${mesh}${hint(name)}`)
  for (const c of n.children ?? []) walk(c, depth + 1)
}
for (const r of roots) walk(r, 0)
