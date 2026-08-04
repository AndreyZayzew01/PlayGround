import { css } from '@codemirror/lang-css'
import { completionStatus } from '@codemirror/autocomplete'
import { indentWithTab, temporarilySetTabFocusMode } from '@codemirror/commands'
import { html } from '@codemirror/lang-html'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { syntaxTree } from '@codemirror/language'
import { lintGutter, linter } from '@codemirror/lint'
import { EditorState, Prec, StateEffect } from '@codemirror/state'
import { keymap, EditorView } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import { oneDark } from '@codemirror/theme-one-dark'
import { normalizeDiagnostic } from '../diagnostics/diagnostics.js'
import { javascriptMemberCompletionSource } from './javascriptCompletions.js'

const languageExtensions = {
  html: html(),
  css: css(),
  javascript: javascript(),
}

const completionExtensions = {
  html: [],
  css: [],
  javascript: javascriptLanguage.data.of({
    autocomplete: javascriptMemberCompletionSource,
  }),
}

export const diagnosticsChangedEffect = StateEffect.define()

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

export function editorExtensions(language, callbacksRef, externalUpdateRef) {
  return [
    basicSetup,
    languageExtensions[language],
    completionExtensions[language],
    oneDark,
    EditorState.tabSize.of(2),
    EditorView.domEventHandlers({
      blur: () => {
        callbacksRef.current.onBlur(language)
      },
    }),
    lintGutter(),
    linter((view) => lintDiagnostics(
      view.state,
      language,
      callbacksRef.current.diagnostics,
      callbacksRef.current.interfaceLanguage,
    ), {
      delay: 0,
      needsRefresh: (update) => update.transactions.some((transaction) =>
        transaction.effects.some((effect) => effect.is(diagnosticsChangedEffect))),
    }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return

      const diagnostics = collectSyntaxDiagnostics(update.state, language)
      callbacksRef.current.onDiagnosticsChange(language, diagnostics)
      if (!externalUpdateRef.current) {
        callbacksRef.current.onChange(update.state.doc.toString())
      }
    }),
    Prec.highest(keymap.of([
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
          callbacksRef.current.onFormat(language)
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
    EditorView.contentAttributes.of({ 'aria-label': `${language.toUpperCase()} code editor` }),
  ]
}
