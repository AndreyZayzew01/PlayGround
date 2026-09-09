import { pickedCompletion } from '@codemirror/autocomplete'
import {
  JSX_ATTRIBUTE_VALUES,
  JSX_GLOBAL_ATTRIBUTES,
  JSX_TAG_ATTRIBUTES,
  JSX_TAGS,
  JSX_VOID_TAGS,
} from './jsxCompletionCatalog.js'
import { analyzeJsxCompletionContext } from './jsxCompletionContext.js'

function localized(language, russian, english) {
  return language === 'ru' ? russian : english
}

function startsWithPrefix(value, prefix) {
  return value.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase())
}

function applyText(text, anchorOffset) {
  return (view, completion, from, to) => {
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + anchorOffset },
      annotations: pickedCompletion.of(completion),
    })
  }
}

function tagCompletion(name, completionContext, language) {
  const isVoid = JSX_VOID_TAGS.has(name)
  const text = isVoid ? `${name} />` : `${name}></${name}>`
  const anchorOffset = isVoid ? name.length + 1 : name.length + 1

  return {
    label: name,
    type: 'type',
    detail: localized(language, 'JSX-тег', 'JSX tag'),
    apply: applyText(text, anchorOffset),
    inlineText: text.slice(completionContext.prefix.length),
  }
}

function attributeCompletion(name, completionContext, language) {
  const isEvent = name.startsWith('on')
  const text = isEvent ? `${name}={() => {}}` : `${name}=""`
  const anchorOffset = isEvent ? text.length - 2 : name.length + 2

  return {
    label: name,
    type: isEvent ? 'function' : 'property',
    detail: localized(
      language,
      isEvent ? 'Событие' : 'Атрибут',
      isEvent ? 'Event' : 'Attribute',
    ),
    apply: applyText(text, anchorOffset),
    inlineText: text.slice(completionContext.prefix.length),
  }
}

function valueInsertion(state, completionContext, value) {
  const { from, to } = completionContext
  const openingQuote = state.doc.sliceString(from - 1, from)
  const isQuoted = openingQuote === '"' || openingQuote === "'"

  if (!isQuoted) {
    return { text: `"${value}"`, anchorOffset: value.length + 2 }
  }

  const hasClosingQuote = state.doc.sliceString(to, to + 1) === openingQuote
  return {
    text: hasClosingQuote ? value : `${value}${openingQuote}`,
    anchorOffset: value.length + 1,
  }
}

function valueCompletion(value, completionContext, context, language) {
  const insertion = valueInsertion(context.state, completionContext, value)
  const visibleText = insertion.text.startsWith('"')
    ? insertion.text.slice(1)
    : insertion.text

  return {
    label: value,
    type: 'enum',
    detail: localized(language, 'Значение', 'Value'),
    apply: applyText(insertion.text, insertion.anchorOffset),
    inlineText: visibleText.slice(completionContext.prefix.length),
  }
}

function attributeNames(tagName) {
  const specific = JSX_TAG_ATTRIBUTES[tagName] ?? []
  const common = JSX_GLOBAL_ATTRIBUTES.filter((name) => !name.startsWith('on'))
  const events = JSX_GLOBAL_ATTRIBUTES.filter((name) => name.startsWith('on'))

  return [...new Set([...specific, ...common, ...events])]
}

function valuesFor(tagName, attributeName) {
  return JSX_ATTRIBUTE_VALUES[`${tagName}:${attributeName}`]
    ?? JSX_ATTRIBUTE_VALUES[attributeName]
    ?? []
}

export function jsxCompletionSource(context, language = 'ru') {
  const completionContext = analyzeJsxCompletionContext(context.state, context.pos)

  if (!completionContext) return null

  const { kind, prefix } = completionContext
  let options
  let validFor

  if (kind === 'tag') {
    options = JSX_TAGS
      .filter((name) => startsWithPrefix(name, prefix))
      .map((name) => tagCompletion(name, completionContext, language))
    validFor = /^[\w-]*$/
  } else if (kind === 'attribute') {
    const existing = new Set(completionContext.existingAttributes)
    options = attributeNames(completionContext.tagName)
      .filter((name) => !existing.has(name) && startsWithPrefix(name, prefix))
      .map((name) => attributeCompletion(name, completionContext, language))
    validFor = /^[\w:-]*$/
  } else {
    options = valuesFor(
      completionContext.tagName,
      completionContext.attributeName,
    )
      .filter((value) => startsWithPrefix(value, prefix))
      .map((value) => valueCompletion(
        value,
        completionContext,
        context,
        language,
      ))
    validFor = /^[^\s"']*$/
  }

  return options.length
    ? { from: completionContext.from, options, validFor }
    : null
}
