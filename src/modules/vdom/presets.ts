import type { CanvasNode, ElementType } from '../../engine/vdom/types'

export interface VdomPreset {
  id: string
  title: string
  /** What to try and what to watch for. */
  hint: string
  start: CanvasNode
  changed: CanvasNode
}

const el = (
  id: string,
  type: ElementType,
  props: Partial<Pick<CanvasNode, 'key' | 'className' | 'text'>> = {},
  children: CanvasNode[] = [],
): CanvasNode => ({ id, type, key: null, className: '', text: '', ...props, children })

const page = (...children: CanvasNode[]) => el('root', 'div', {}, children)

/** Rows with an uncontrolled input, whose typed text belongs to the DOM node. */
const people = (names: string[], keyOf: (name: string, index: number) => string | null) =>
  page(
    el(
      'list',
      'ul',
      {},
      names.map((name, i) =>
        el(`row-${name}`, 'li', { key: keyOf(name, i) }, [
          el(`name-${name}`, 'p', { text: name }),
          el(`input-${name}`, 'input'),
        ]),
      ),
    ),
  )

const PEOPLE = ['Ada', 'Grace', 'Alan']

const prepend = (keyOf: (name: string, index: number) => string | null) => ({
  start: people(PEOPLE, keyOf),
  changed: people(['Edsger', ...PEOPLE], keyOf),
})

const letters = (order: string) =>
  page(
    el(
      'list',
      'ul',
      {},
      [...order].map((c) => el(`row-${c}`, 'li', { key: c, text: `Row ${c.toUpperCase()}` })),
    ),
  )

const card = (type: 'div' | 'section') =>
  page(
    el('card', type, { className: 'card' }, [
      el('title', 'h1', { text: 'Profile' }),
      el('field', 'input'),
      el('save', 'button', { text: 'Save' }),
    ]),
  )

export const VDOM_PRESETS: VdomPreset[] = [
  {
    id: 'prepend-none',
    title: 'Prepend, no keys',
    hint: "Type in Ada's input first. Afterwards your text sits next to Edsger, because React matched the rows by position.",
    ...prepend(() => null),
  },
  {
    id: 'prepend-index',
    title: 'Prepend, index keys',
    hint: "Type in Ada's input first. Index keys give the same wrong result as no keys: every key now names a different person.",
    ...prepend((_, i) => String(i)),
  },
  {
    id: 'prepend-stable',
    title: 'Prepend, stable keys',
    hint: "Type in Ada's input first. This time the text stays with Ada, and the DOM needs one insert.",
    ...prepend((name) => name.toLowerCase()),
  },
  {
    id: 'retag-parent',
    title: 'Change parent type',
    hint: 'Type in the input first. Changing div to section destroys the whole subtree, including your text.',
    start: card('div'),
    changed: card('section'),
  },
  {
    id: 'last-to-first',
    title: 'Last row to first',
    hint: 'You moved one row, but React moves the other three. Watch lastPlacedIndex jump to 3 on the first match.',
    start: letters('abcd'),
    changed: letters('dabc'),
  },
  {
    id: 'first-to-last',
    title: 'First row to last',
    hint: 'The mirror image of the previous one costs a single move, because the other rows are still in ascending order.',
    start: letters('abcd'),
    changed: letters('bcda'),
  },
]
