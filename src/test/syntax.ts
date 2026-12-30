import { expect } from 'vitest'

/** Fails when the source isn't valid TSX. */
export async function expectValidJsx(source: string) {
  const { transformWithOxc } = await import('vite')
  await expect(transformWithOxc(source, 'generated.tsx')).resolves.toBeDefined()
}
