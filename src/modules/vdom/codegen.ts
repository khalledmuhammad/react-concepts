import type { CanvasNode } from '../../engine/vdom/types'
import type { CodeLine } from '../../ui/code'

/** Generates the component whose render produced this canvas. */
export function generateVdomCode(root: CanvasNode): CodeLine[] {
  return [
    { text: 'export default function App() {' },
    { text: '  return (' },
    ...element(root, 2),
    { text: '  )' },
    { text: '}' },
  ]
}

function element(node: CanvasNode, depth: number): CodeLine[] {
  const indent = '  '.repeat(depth)
  const open = `${indent}<${node.type}${attribute('key', node.key)}${attribute('className', node.className)}`
  if (node.children.length > 0) {
    return [
      { text: `${open}>`, anchor: node.id },
      ...node.children.flatMap((child) => element(child, depth + 1)),
      { text: `${indent}</${node.type}>` },
    ]
  }
  if (node.text) {
    const text = isPlain(node.text) ? node.text : `{${JSON.stringify(node.text)}}`
    return [{ text: `${open}>${text}</${node.type}>`, anchor: node.id }]
  }
  return [{ text: `${open} />`, anchor: node.id }]
}

function attribute(name: string, value: string | null): string {
  if (!value) return ''
  return isPlain(value) ? ` ${name}="${value}"` : ` ${name}={${JSON.stringify(value)}}`
}

/** Whether JSX reads the value literally, both as text and inside a quoted attribute. */
function isPlain(value: string): boolean {
  return value === value.trim() && !/[<>{}"\\&\r\n]/.test(value)
}
