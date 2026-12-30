import { expect, test } from 'vitest'
import { node } from '../../test/nodes'
import { expectValidJsx } from '../../test/syntax'
import { generateVdomCode } from './codegen'

const code = (root: Parameters<typeof generateVdomCode>[0]) =>
  generateVdomCode(root)
    .map((l) => l.text)
    .join('\n')

test('nests and indents children', async () => {
  const root = node('div', { id: 'root', className: 'card' }, [
    node('ul', { id: 'list' }, [node('li', { key: 'a', text: 'Ada' }), node('li', { key: 'b' })]),
    node('input', { id: 'in' }),
  ])
  expect(code(root)).toBe(`export default function App() {
  return (
    <div className="card">
      <ul>
        <li key="a">Ada</li>
        <li key="b" />
      </ul>
      <input />
    </div>
  )
}`)
  await expectValidJsx(code(root))
})

test("anchors each element's opening line to its node id", () => {
  const root = node('div', { id: 'root' }, [node('p', { id: 'p1', text: 'hi' })])
  expect(generateVdomCode(root).filter((l) => l.anchor)).toEqual([
    { text: '    <div>', anchor: 'root' },
    { text: '      <p>hi</p>', anchor: 'p1' },
  ])
})

test.each(['a < b', '{x}', 'a > b', 'say "hi"', 'back\\slash', 'a &amp; b', '  padded  ', "it's", 'line\nbreak'])(
  'escapes special characters in %j',
  async (value) => {
    const root = node('div', { id: 'root' }, [
      node('p', { id: 'p', key: value, className: value, text: value }),
    ])
    const line = generateVdomCode(root).find((l) => l.anchor === 'p')!.text
    const literal = JSON.stringify(value)
    if (value !== "it's") {
      expect(line.trim()).toBe(`<p key={${literal}} className={${literal}}>{${literal}}</p>`)
    }
    await expectValidJsx(code(root))
  },
)
