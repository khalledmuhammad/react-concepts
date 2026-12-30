import type { ComponentName, RerenderSetup } from '../../engine/rerender/types'
import type { CodeLine } from '../../ui/code'

/** Generates the module's component tree with the applied hooks and memo wrappers. */
export function generateRerenderCode(setup: RerenderSetup): CodeLine[] {
  const { memo, consumers, stable } = setup

  const imports = [
    'createContext',
    memo.length > 0 && 'memo',
    stable.includes('onSelect') && 'useCallback',
    consumers.length > 0 && 'useContext',
    stable.some((slot) => slot !== 'onSelect') && 'useMemo',
    'useState',
  ].filter(Boolean)

  const object = (slot: 'filters' | 'options', literal: string) =>
    stable.includes(slot)
      ? `  const ${slot} = useMemo(() => (${literal}), [])`
      : `  const ${slot} = ${literal}`

  const component = (
    name: Exclude<ComponentName, 'App'>,
    params: string,
    values: string[],
    children: string[],
  ): CodeLine[] => {
    const wrapped = memo.includes(name)
    const head = `function ${name}({ ${params} }) {`
    return lines(
      '',
      { text: wrapped ? `const ${name} = memo(${head}` : head, anchor: name },
      '  const [count, setCount] = useState(0)',
      ...(consumers.includes(name) ? ['  const { theme } = useContext(ThemeContext)'] : []),
      ...values,
      '  return (',
      consumers.includes(name) ? '    <div data-theme={theme}>' : '    <div>',
      `      <button onClick={() => setCount(count + 1)}>${name}: {count}</button>`,
      ...children.map((child) => `      ${child}`),
      '    </div>',
      '  )',
      wrapped ? '})' : '}',
    )
  }

  return [
    ...lines(
      `import { ${imports.join(', ')} } from 'react'`,
      '',
      "const ThemeContext = createContext({ theme: 'dark' })",
      'const ITEMS = [1, 2, 3]',
      '',
      { text: 'export default function App() {', anchor: 'App' },
      '  const [count, setCount] = useState(0)',
      "  const [theme, setTheme] = useState('dark')",
      object('filters', "{ status: 'open' }"),
      stable.includes('onSelect')
        ? '  const onSelect = useCallback((id) => console.log(id), [])'
        : '  const onSelect = (id) => console.log(id)',
      stable.includes('contextValue')
        ? '  const contextValue = useMemo(() => ({ theme }), [theme])'
        : '  const contextValue = { theme }',
      '  return (',
      '    <ThemeContext value={contextValue}>',
      '      <button onClick={() => setCount(count + 1)}>App: {count}</button>',
      "      <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>Theme</button>",
      '      <Header title="Overview" />',
      '      <Dashboard filters={filters} onSelect={onSelect} />',
      '    </ThemeContext>',
      '  )',
      '}',
    ),
    ...component('Header', 'title', [], ['<h1>{title}</h1>']),
    ...component(
      'Dashboard',
      'filters, onSelect',
      [object('options', '{ smooth: true }')],
      ['<Chart options={options} />', '<List items={ITEMS} onSelect={onSelect} />'],
    ),
    ...component('Chart', 'options', [], []),
    ...component('List', 'items, onSelect', [], [
      '{items.map((id) => (',
      '  <Row key={id} id={id} onSelect={onSelect} />',
      '))}',
    ]),
    ...component('Row', 'id, onSelect', [], [
      '<button onClick={() => onSelect(id)}>Select {id}</button>',
    ]),
  ]
}

const lines = (...items: (string | CodeLine)[]): CodeLine[] =>
  items.map((item) => (typeof item === 'string' ? { text: item } : item))
