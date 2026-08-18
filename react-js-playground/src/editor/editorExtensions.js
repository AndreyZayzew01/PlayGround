import { css } from '@codemirror/lang-css'
import {
  acceptCompletion,
  autocompletion,
  completionStatus,
} from '@codemirror/autocomplete'
import { indentWithTab, temporarilySetTabFocusMode } from '@codemirror/commands'
import { html } from '@codemirror/lang-html'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  syntaxTree,
} from '@codemirror/language'
import { lintGutter, linter } from '@codemirror/lint'
import { EditorState, Prec, StateEffect } from '@codemirror/state'
import { keymap, EditorView } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import { oneDark } from '@codemirror/theme-one-dark'
import { normalizeDiagnostic } from '../diagnostics/diagnostics.js'
import { javascriptMemberCompletionSource } from './javascriptCompletions.js'
import { jsxCompletionSource as contextualJsxCompletionSource } from './jsxCompletions.js'
import { jsxInlineCompletionExtension } from './jsxInlineCompletion.js'
import { reactCompletionSource } from './reactCompletions.js'

const languageExtensions = {
  html: html(),
  css: css(),
  javascript: javascript(),
  jsx: javascript({ jsx: true }),
}

function jsxCompletionSource(callbacksRef) {
  return (context) => {
    const jsxCompletion = contextualJsxCompletionSource(
      context,
      callbacksRef.current.interfaceLanguage,
    )

    if (jsxCompletion) return jsxCompletion

    const memberCompletion = javascriptMemberCompletionSource(context)
    const reactCompletion = reactCompletionSource(context)

    if (!memberCompletion) return reactCompletion

    return {
      ...memberCompletion,
      options: [...memberCompletion.options, ...reactCompletion.options],
    }
  }
}

function completionExtension(language, callbacksRef) {
  if (language === 'javascript') {
    return javascriptLanguage.data.of({
      autocomplete: javascriptMemberCompletionSource,
    })
  }

  if (language === 'jsx') {
    return javascriptLanguage.data.of({
      autocomplete: jsxCompletionSource(callbacksRef),
    })
  }

  return []
}

export const diagnosticsChangedEffect = StateEffect.define()

const lightEditorTheme = EditorView.theme({
  '&': {
    color: '#172033',
    backgroundColor: '#ffffff',
  },
  '.cm-content': { caretColor: '#4f46e5' },
  '.cm-gutters': {
    color: '#667085',
    backgroundColor: '#f6f8fc',
    borderRightColor: '#d8deea',
  },
  '&.cm-focused .cm-cursor': { borderLeftColor: '#4f46e5' },
  '&.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: '#c7d2fe',
  },
}, { dark: false })

export const editorThemeExtension = (theme) =>
  theme === 'light'
    ? [
        lightEditorTheme,
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      ]
    : oneDark

export function isValidDiagnosticRange(diagnostic, documentLength) {
  return Number.isInteger(documentLength) &&
    documentLength >= 0 &&
    Number.isInteger(diagnostic?.from) &&
    Number.isInteger(diagnostic?.to) &&
    diagnostic.from >= 0 &&
    diagnostic.from <= diagnostic.to &&
    diagnostic.to <= documentLength
}

export function collectSyntaxDiagnostics(state, language) {
  const diagnostics = []

  syntaxTree(state).iterate({
    enter: ({ from, to, type }) => {
      if (!type.isError) return

      const line = state.doc.lineAt(Math.min(from, state.doc.length))
      diagnostics.push({
        source: language,
        severity: 'error',
        message: 'Syntax error',
        line: line.number,
        column: from - line.from + 1,
        from,
        to: Math.min(state.doc.length, Math.max(from + 1, to)),
      })
    },
  })

  return diagnostics
}

function lintDiagnostics(state, language, diagnostics, interfaceLanguage) {
  const parserDiagnostics = collectSyntaxDiagnostics(state, language)
  const displayedDiagnostics = [...parserDiagnostics, ...diagnostics]
    .filter((diagnostic) =>
      diagnostic.source === language &&
      isValidDiagnosticRange(diagnostic, state.doc.length))
  const seen = new Set()

  return displayedDiagnostics.filter((diagnostic) => {
    const key = `${diagnostic.source}:${diagnostic.from}:${diagnostic.to}:${diagnostic.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).map((diagnostic) => {
    const localized = normalizeDiagnostic(diagnostic, interfaceLanguage)
    return {
      from: diagnostic.from,
      to: diagnostic.to,
      severity: diagnostic.severity,
      source: diagnostic.source,
      message: `${localized.explanation}: ${localized.message}`,
    }
  })
}

export function editorExtensions(
  language,
  callbacksRef,
  externalUpdateRef,
  sourceId = language,
  ariaLabel = `${language.toUpperCase()} code editor`,
) {
  return [
    basicSetup,
    autocompletion({ interactionDelay: 0 }),
    languageExtensions[language],
    completionExtension(language, callbacksRef),
    language === 'jsx' ? jsxInlineCompletionExtension : [],
    EditorState.tabSize.of(2),
    EditorView.domEventHandlers({
      blur: () => {
        callbacksRef.current.onBlur(sourceId)
      },
    }),
    lintGutter(),
    linter((view) => lintDiagnostics(
      view.state,
      sourceId,
      callbacksRef.current.diagnostics,
      callbacksRef.current.interfaceLanguage,
    ), {
      delay: 0,
      needsRefresh: (update) => update.transactions.some((transaction) =>
        transaction.effects.some((effect) => effect.is(diagnosticsChangedEffect))),
    }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return

      const diagnostics = collectSyntaxDiagnostics(update.state, sourceId)
      callbacksRef.current.onDiagnosticsChange(sourceId, diagnostics)
      if (!externalUpdateRef.current) {
        callbacksRef.current.onChange(update.state.doc.toString())
      }
    }),
    Prec.highest(keymap.of([
      {
        key: 'Tab',
        run: (view) => completionStatus(view.state) === 'active'
          ? acceptCompletion(view)
          : false,
      },
      indentWithTab,
      {
        key: 'Escape',
        run: (view) => completionStatus(view.state)
          ? false
          : temporarilySetTabFocusMode(view),
      },
      {
        key: 'Mod-Shift-f',
        run: () => {
          callbacksRef.current.onFormat(sourceId)
          return true
        },
      },
      {
        key: 'Mod-Enter',
        run: () => {
          callbacksRef.current.onRun()
          return true
        },
      },
    ])),
    EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
  ]
}
