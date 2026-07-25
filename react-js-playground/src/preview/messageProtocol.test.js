import { describe, expect, it } from 'vitest'
import {
  PREVIEW_EVENT_TYPES,
  createRunDescriptor,
  createRunIdentity,
  isPreviewEvent,
} from './messageProtocol.js'

describe('message protocol', () => {
  it('creates unique JavaScript-safe run credentials', () => {
    const first = createRunIdentity()
    const second = createRunIdentity()

    expect(first.runId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
    expect(first.runId).not.toBe(second.runId)
    expect(first.token).toMatch(/^[0-9a-f]{32}$/)
    expect(first.token).not.toBe(second.token)
    expect(first.guardIdentifier).toMatch(/^__playgroundGuard_[0-9a-f]{32}$/)
    expect(first.guardIdentifier).not.toBe(second.guardIdentifier)
    expect(first.timeoutMs).toBe(2000)
  })

  it('combines identity with only prepared project strings', () => {
    const identity = {
      runId: 'run-1',
      token: 'token-1',
      guardIdentifier: '__playgroundGuard_1',
      timeoutMs: 2000,
      ignored: 'identity metadata',
    }
    const project = {
      html: '<main>Safe</main>',
      css: 'main { color: green; }',
      javascript: '2 + 3',
      ignored: 'project metadata',
    }

    expect(createRunDescriptor(project, identity)).toEqual({
      runId: 'run-1',
      token: 'token-1',
      guardIdentifier: '__playgroundGuard_1',
      timeoutMs: 2000,
      html: '<main>Safe</main>',
      css: 'main { color: green; }',
      javascript: '2 + 3',
    })
  })

  it('accepts every allowed credentialed event from the active iframe and run', () => {
    const frameWindow = {}
    const activeRun = { runId: 'r1', token: 't1' }

    for (const type of PREVIEW_EVENT_TYPES) {
      if (type === 'ready') continue
      expect(isPreviewEvent({
        source: frameWindow,
        data: {
          channel: 'playground',
          type,
          runId: 'r1',
          token: 't1',
        },
      }, frameWindow, activeRun)).toBe(true)
    }
  })

  it('accepts ready from the active iframe before credentials are attached', () => {
    const frameWindow = {}
    const ready = {
      source: frameWindow,
      data: { channel: 'playground', type: 'ready' },
    }

    expect(isPreviewEvent(ready, frameWindow, null)).toBe(true)
    expect(isPreviewEvent(ready, frameWindow, { runId: 'r1', token: 't1' })).toBe(true)
  })

  it.each([
    ['missing iframe window', null, { source: null }],
    ['wrong source', {}, { source: {} }],
    ['missing data', {}, { data: null }],
    ['wrong channel', {}, { data: { channel: 'other' } }],
    ['unknown type', {}, { data: { type: 'run' } }],
    ['wrong run', {}, { data: { runId: 'stale' } }],
    ['wrong token', {}, { data: { token: 'wrong' } }],
  ])('rejects an event with %s', (_label, frameWindowOverride, eventOverride) => {
    const frameWindow = {}
    const activeRun = { runId: 'r1', token: 't1' }
    const event = {
      source: frameWindow,
      data: {
        channel: 'playground',
        type: 'console',
        runId: 'r1',
        token: 't1',
      },
      ...eventOverride,
    }

    if (eventOverride.data) {
      event.data = {
        channel: 'playground',
        type: 'console',
        runId: 'r1',
        token: 't1',
        ...eventOverride.data,
      }
    }

    expect(isPreviewEvent(
      event,
      frameWindowOverride === null ? null : frameWindow,
      activeRun,
    )).toBe(false)
  })

  it('rejects credentialed events when no run is active', () => {
    const frameWindow = {}
    expect(isPreviewEvent({
      source: frameWindow,
      data: {
        channel: 'playground',
        type: 'complete',
        runId: 'r1',
        token: 't1',
      },
    }, frameWindow, null)).toBe(false)
  })
})
