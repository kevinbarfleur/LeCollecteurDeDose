// Three.js works out the transform of every texture of every material again at every frame
// (`refreshTransformUniform`: its repeat, offset and rotation turned into a matrix), even when they
// never change. The stone's maps are many, on many pieces: on the Temple's page this function came
// first in a trace (December 12, 2026, the main thread four times slower), and no longer shows once
// the transforms are kept.
//
// Once a scene is built, its textures keep the transform they were given: each matrix is worked out
// once, and three.js reads it as it is from then on. A texture whose repeat or offset later changes
// must call `texture.updateMatrix()` itself (none does today).
type Texture = { isTexture: true, matrixAutoUpdate: boolean, updateMatrix(): void }
type Node = { material?: unknown, traverse(visit: (node: Node) => void): void }

export function freezeTextureTransforms(root: Node) {
  const seen = new Set<Texture>()
  root.traverse(node => {
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : []
    for (const material of materials) {
      for (const value of Object.values(material as Record<string, unknown>)) {
        const texture = value as Texture | null
        if (!texture?.isTexture || seen.has(texture)) continue
        seen.add(texture)
        texture.updateMatrix()
        texture.matrixAutoUpdate = false
      }
    }
  })
}
