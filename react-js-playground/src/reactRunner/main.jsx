import * as React from 'react'
import * as ReactDOMClient from 'react-dom/client'
import * as ReactJsxRuntime from 'react/jsx-runtime'
import { executeReactProject } from './executeReactProject.js'
import { isReactRunDescriptor } from './reactMessageProtocol.js'

let cleanup = () => {}

function post(descriptor, type, details = {}) {
  window.parent.postMessage({
    channel: 'react-playground',
    type,
    runId: descriptor.runId,
    token: descriptor.token,
    generation: descriptor.generation,
    ...details,
  }, '*')
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || !isReactRunDescriptor(event.data)) return

  cleanup()
  const descriptor = event.data
  cleanup = executeReactProject({
    descriptor,
    runtimes: { React, ReactDOMClient, ReactJsxRuntime },
    targetDocument: document,
    emit: (eventData) => post(descriptor, eventData.type, eventData),
  })
})

window.parent.postMessage({ channel: 'react-playground', type: 'ready' }, '*')
