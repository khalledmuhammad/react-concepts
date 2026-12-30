import { expect, test } from 'vitest'
import {
  COMPONENTS,
  STABLE_SLOTS,
  type ComponentName,
  type RerenderSetup,
  type StableSlot,
} from '../../engine/rerender/types'
import { expectValidJsx } from '../../test/syntax'
import { generateRerenderCode } from './codegen'
import { applyToken, EMPTY_SETUP, planDrop, removeToken, TOKENS, type Token } from './tokens'

const VALID: Record<Token, (ComponentName | StableSlot)[]> = {
  memo: ['Header', 'Dashboard', 'Chart', 'List', 'Row'],
  useContext: ['Header', 'Dashboard', 'Chart', 'List', 'Row'],
  useMemo: ['filters', 'options', 'contextValue'],
  useCallback: ['onSelect'],
}

const apply = (setup: RerenderSetup, token: Token, target: ComponentName | StableSlot) => {
  const result = applyToken(setup, token, target)
  if (!result.ok) throw new Error(result.reason)
  return result.setup
}
const reason = (token: Token, target: ComponentName | StableSlot) => {
  const result = applyToken(EMPTY_SETUP, token, target)
  if (result.ok) throw new Error('expected a refusal')
  return result.reason
}

test('each token is accepted by exactly the targets in the spec', () => {
  for (const token of TOKENS) {
    for (const target of [...COMPONENTS, ...STABLE_SLOTS]) {
      expect(applyToken(EMPTY_SETUP, token, target).ok, `${token} on ${target}`).toBe(
        VALID[token].includes(target),
      )
    }
  }
})

test('refusals explain themselves', () => {
  expect(reason('memo', 'App')).toMatch(/props/)
  expect(reason('useContext', 'App')).toMatch(/provider/)
  expect(reason('useMemo', 'onSelect')).toMatch(/useCallback/)
  expect(reason('useCallback', 'filters')).toMatch(/useMemo/)
})

test('applying the same token twice changes nothing', () => {
  const once = apply(EMPTY_SETUP, 'memo', 'Header')
  expect(apply(once, 'memo', 'Header')).toBe(once)
})

test('every token can be removed again', () => {
  for (const token of TOKENS) {
    const target = VALID[token][0]
    const applied = apply(EMPTY_SETUP, token, target)
    expect(applied).not.toEqual(EMPTY_SETUP)
    expect(removeToken(applied, token, target)).toEqual(EMPTY_SETUP)
  }
})

test('planDrop applies, moves and removes tokens', () => {
  expect(planDrop(EMPTY_SETUP, 'token:memo', 'component:Row2')).toEqual({
    ok: true,
    setup: { ...EMPTY_SETUP, memo: ['Row'] },
  })
  expect(planDrop(EMPTY_SETUP, 'token:useMemo', 'value:filters')).toEqual({
    ok: true,
    setup: { ...EMPTY_SETUP, stable: ['filters'] },
  })
  expect(planDrop(EMPTY_SETUP, 'token:memo', null)).toBeNull()

  const shielded = apply(EMPTY_SETUP, 'memo', 'Header')
  expect(planDrop(shielded, 'applied:memo:Header', 'component:Chart')).toEqual({
    ok: true,
    setup: { ...EMPTY_SETUP, memo: ['Chart'] },
  })
  for (const away of [null, 'shelf']) {
    expect(planDrop(shielded, 'applied:memo:Header', away)).toEqual({ ok: true, setup: EMPTY_SETUP })
  }
})

test('dropping an applied token back where it was changes nothing', () => {
  const shielded = apply(EMPTY_SETUP, 'memo', 'Header')
  expect(planDrop(shielded, 'applied:memo:Header', 'component:Header')).toBeNull()
})

test('a refused move keeps the token where it was', () => {
  const shielded = apply(EMPTY_SETUP, 'memo', 'Header')
  expect(planDrop(shielded, 'applied:memo:Header', 'component:App')).toMatchObject({ ok: false })
})

const source = (setup: RerenderSetup) =>
  generateRerenderCode(setup)
    .map((l) => l.text)
    .join('\n')

test('generated code reflects each token', async () => {
  const plain = source(EMPTY_SETUP)
  expect(plain).toContain('function Header({ title })')
  expect(plain).toContain("const filters = { status: 'open' }")
  expect(plain).not.toMatch(/memo\(|useMemo|useCallback|useContext/)
  await expectValidJsx(plain)

  const full = source({
    memo: ['Header', 'Dashboard', 'Chart', 'List', 'Row'],
    consumers: ['Header', 'Row'],
    stable: [...STABLE_SLOTS],
  })
  expect(full).toContain('const Header = memo(function Header({ title })')
  expect(full).toContain("const filters = useMemo(() => ({ status: 'open' }), [])")
  expect(full).toContain('const contextValue = useMemo(() => ({ theme }), [theme])')
  expect(full).toContain('const onSelect = useCallback(')
  expect(full.match(/const \{ theme \} = useContext\(ThemeContext\)/g)).toHaveLength(2)
  expect(full).toContain(
    "import { createContext, memo, useCallback, useContext, useMemo, useState } from 'react'",
  )
  await expectValidJsx(full)
})

test('each component is anchored once', () => {
  const anchors = generateRerenderCode(EMPTY_SETUP).flatMap((l) => l.anchor ?? [])
  expect(anchors.toSorted()).toEqual([...COMPONENTS].toSorted())
})
