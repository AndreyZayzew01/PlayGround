import {
  completionStatus,
  selectedCompletion,
} from '@codemirror/autocomplete'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
} from '@codemirror/view'

class InlineCompletionWidget extends WidgetType {
  constructor(text) {
    super()
    this.text = text
  }

  eq(other) {
    return other.text === this.text
  }

  toDOM() {
    const element = document.createElement('span')
    element.className = 'cm-jsx-inline-completion'
    element.setAttribute('aria-hidden', 'true')
    element.textContent = this.text
    return element
  }

  ignoreEvent() {
    return true
  }
}

function inlineCompletionDecorations(view) {
  const completion = completionStatus(view.state) === 'active'
    ? selectedCompletion(view.state)
    : null
  const text = view.hasFocus ? completion?.inlineText : ''

  if (!text) return Decoration.none

  return Decoration.set([
    Decoration.widget({
      widget: new InlineCompletionWidget(text),
      side: 1,
    }).range(view.state.selection.main.head),
  ])
}

const inlineCompletionPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.decorations = inlineCompletionDecorations(view)
  }

  update(update) {
    this.decorations = inlineCompletionDecorations(update.view)
  }
}, {
  decorations: (plugin) => plugin.decorations,
})

const inlineCompletionTheme = EditorView.baseTheme({
  '.cm-jsx-inline-completion': {
    color: 'var(--text-muted)',
    opacity: '0.72',
    pointerEvents: 'none',
  },
})

export const jsxInlineCompletionExtension = [
  inlineCompletionPlugin,
  inlineCompletionTheme,
]
