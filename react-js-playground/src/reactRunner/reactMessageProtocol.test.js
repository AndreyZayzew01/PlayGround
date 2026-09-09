import { describe, expect, it } from 'vitest'
import {
  REACT_RUNNER_EVENT_TYPES,
  createReactRunDescriptor,
  isReactRunnerEvent,
  isReactRunDescriptor,
} from './reactMessageProtocol.js'

const identity = { runId: 'run-1', token: 'token-1' }
const compiled = {
  entry: 'src/main.jsx',
  modules: { 'src/main.jsx': { code: 'module.exports = {}', dependencies: {} } },
  css: 'main { color: green; }',
  sources: { 'src/main.jsx': 'export default null' },
}

describe('React runner message protocol', () => {
  it('allows the runner to confirm a successful React render', () => {
    expect(REACT_RUNNER_EVENT_TYPES).toContain('render-success')
  })

  it('creates a descriptor containing only compiled project data and run identity', () => {
    expect(createReactRunDescriptor(compiled, identity, 3)).toEqual({
      channel: 'react-playground',
      runId: 'run-1',
      token: 'token-1',
      generation: 3,
      entry: compiled.entry,
      modules: compiled.modules,
      css: compiled.css,
      sources: compiled.sources,
    })
  })

  it('accepts only structurally valid run descriptors', () => {
    expect(isReactRunDescriptor(createReactRunDescriptor(compiled, identity, 3))).toBe(true)
    expect(isReactRunDescriptor({ ...createReactRunDescriptor(compiled, identity, 3), generation: -1 })).toBe(false)
    expect(isReactRunDescriptor({ ...createReactRunDescriptor(compiled, identity, 3), modules: null })).toBe(false)
    expect(isReactRunDescriptor({ ...createReactRunDescriptor(compiled, identity, 3), channel: 'other' })).toBe(false)
  })

  it('accepts only allowed events from the active iframe and generation', () => {
    const frameWindow = {}
    const activeRun = { ...identity, generation: 3 }

    for (const type of REACT_RUNNER_EVENT_TYPES) {
      expect(isReactRunnerEvent({
        source: frameWindow,
        data: { channel: 'react-playground', type, ...activeRun },
      }, frameWindow, activeRun)).toBe(true)
    }
  })

  it.each([
    ['the wrong iframe', {}, { source: {} }],
    ['a stale run id', {}, { data: { runId: 'old-run' } }],
    ['a stale token', {}, { data: { token: 'old-token' } }],
    ['a stale generation', {}, { data: { generation: 2 } }],
    ['a wrong channel', {}, { data: { channel: 'other' } }],
    ['an unknown event type', {}, { data: { type: 'run' } }],
  ])('rejects %s', (_label, _frame, override) => {
    const frameWindow = {}
    const activeRun = { ...identity, generation: 3 }
    const event = {
      source: frameWindow,
      data: { channel: 'react-playground', type: 'console', ...activeRun },
      ...override,
    }
    if (override.data) event.data = { ...event.data, ...override.data }

    expect(isReactRunnerEvent(event, frameWindow, activeRun)).toBe(false)
  })
})
