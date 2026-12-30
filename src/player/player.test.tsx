import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Trace } from '../engine/trace'
import { PlayerControls } from './PlayerControls'
import { usePlayer } from './usePlayer'
import { useShortcuts } from './useShortcuts'

const makeTrace = (count = 3): Trace<number, null> => ({
  prediction: null,
  steps: Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    phase: 'render',
    title: `Step ${i}`,
    detail: '',
    nodeIds: [],
    snapshot: i,
  })),
})

const setup = (autoPlay: boolean, trace = makeTrace()) =>
  renderHook(({ t }) => usePlayer(t, { autoPlay }), { initialProps: { t: trace } })

const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

test('auto-plays one step every 900ms and stops on the last', () => {
  const { result } = setup(true)
  expect(result.current).toMatchObject({ index: 0, playing: true, count: 3 })
  tick(899)
  expect(result.current.index).toBe(0)
  tick(1)
  expect(result.current.index).toBe(1)
  tick(900)
  expect(result.current).toMatchObject({ index: 2, playing: false })
  tick(5000)
  expect(result.current.index).toBe(2)
})

test('plays twice as fast at 2x', () => {
  const { result } = setup(true)
  act(() => result.current.setSpeed(2))
  tick(450)
  expect(result.current.index).toBe(1)
})

test('next and prev clamp at the ends and pause playback', () => {
  const { result } = setup(true)
  act(() => result.current.prev())
  expect(result.current).toMatchObject({ index: 0, playing: false })
  for (let i = 0; i < 5; i++) act(() => result.current.next())
  expect(result.current).toMatchObject({ index: 2, playing: false })
})

test('play on the last step restarts from the first', () => {
  const { result } = setup(false)
  act(() => result.current.seek(2))
  act(() => result.current.play())
  expect(result.current).toMatchObject({ index: 0, playing: true })
})

test('reset returns to the first step and pauses', () => {
  const { result } = setup(true)
  tick(900)
  act(() => result.current.reset())
  expect(result.current).toMatchObject({ index: 0, playing: false })
})

test('a new trace during playback starts at step 0 and plays', () => {
  const { result, rerender } = setup(true)
  tick(900)
  rerender({ t: makeTrace(5) })
  expect(result.current).toMatchObject({ index: 0, playing: true, count: 5 })
})

test('autoPlay false opens paused on step 0', () => {
  const { result } = setup(false)
  tick(5000)
  expect(result.current).toMatchObject({ index: 0, playing: false })
  expect(result.current.step?.title).toBe('Step 0')
})

test('a null trace has no step', () => {
  const { result } = renderHook(() => usePlayer<number>(null, { autoPlay: true }))
  expect(result.current).toMatchObject({ step: null, count: 0, playing: false })
})

function Harness() {
  const player = usePlayer(makeTraceOnce, { autoPlay: false })
  useShortcuts(player)
  return (
    <>
      <output>{`${player.index}:${player.playing}`}</output>
      <PlayerControls player={player} />
      <input aria-label="text" />
      <textarea aria-label="area" />
      <select aria-label="pick" />
      <button type="button">plain</button>
      <div data-draggable tabIndex={0} data-testid="drag" />
    </>
  )
}
const makeTraceOnce = makeTrace()

const status = () => screen.getByText(/^\d:(true|false)$/).textContent

test('Space, arrows, Home and End control playback', () => {
  render(<Harness />)
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(status()).toBe('1:false')
  fireEvent.keyDown(document.body, { key: 'End' })
  expect(status()).toBe('2:false')
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  expect(status()).toBe('1:false')
  fireEvent.keyDown(document.body, { key: 'Home' })
  expect(status()).toBe('0:false')
  fireEvent.keyDown(document.body, { key: ' ' })
  expect(status()).toBe('0:true')
  fireEvent.keyDown(document.body, { key: ' ' })
  expect(status()).toBe('0:false')
})

test('shortcuts are ignored from interactive targets', () => {
  render(<Harness />)
  const targets = [
    screen.getByLabelText('text'),
    screen.getByLabelText('area'),
    screen.getByLabelText('pick'),
    screen.getByText('plain'),
    screen.getByRole('slider'),
    screen.getByTestId('drag'),
  ]
  for (const target of targets) {
    fireEvent.keyDown(target, { key: 'ArrowRight' })
    fireEvent.keyDown(target, { key: ' ' })
    expect(status()).toBe('0:false')
  }
})

test('shortcuts leave browser key combinations alone', () => {
  render(<Harness />)
  fireEvent.keyDown(document.body, { key: 'ArrowRight', altKey: true })
  expect(status()).toBe('0:false')
})

test('controls step, scrub and report position', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
  expect(status()).toBe('1:false')
  expect(screen.getByText('2 / 3')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } })
  expect(status()).toBe('2:false')
  fireEvent.click(screen.getByRole('button', { name: 'First step' }))
  expect(status()).toBe('0:false')
})
