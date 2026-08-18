export const JSX_TAGS = [
  'a', 'article', 'aside', 'button', 'div', 'fieldset', 'footer', 'form',
  'h1', 'h2', 'h3', 'header', 'img', 'input', 'label', 'li', 'main', 'nav',
  'ol', 'option', 'p', 'section', 'select', 'span', 'textarea', 'ul',
]

export const JSX_VOID_TAGS = new Set(['img', 'input'])

export const JSX_GLOBAL_ATTRIBUTES = [
  'className', 'id', 'style', 'title', 'role', 'tabIndex', 'hidden',
  'aria-label', 'onClick', 'onChange', 'onInput', 'onSubmit', 'onFocus',
  'onBlur', 'onKeyDown', 'onKeyUp',
]

export const JSX_TAG_ATTRIBUTES = {
  a: ['href', 'target', 'rel', 'download'],
  button: ['type', 'disabled', 'name', 'value'],
  form: ['action', 'method', 'noValidate', 'autoComplete'],
  img: ['src', 'alt', 'width', 'height', 'loading'],
  input: [
    'type', 'value', 'defaultValue', 'placeholder', 'name', 'checked',
    'defaultChecked', 'disabled', 'required', 'min', 'max', 'step',
    'autoComplete',
  ],
  label: ['htmlFor'],
  option: ['value', 'disabled'],
  select: ['value', 'defaultValue', 'multiple', 'disabled', 'required', 'name'],
  textarea: [
    'value', 'defaultValue', 'placeholder', 'rows', 'cols', 'maxLength',
  ],
}

export const JSX_ATTRIBUTE_VALUES = {
  'input:type': [
    'text', 'email', 'number', 'password', 'checkbox', 'radio', 'date',
    'file', 'search', 'tel', 'url',
  ],
  'button:type': ['button', 'submit', 'reset'],
  'form:method': ['get', 'post'],
  'a:target': ['_self', '_blank', '_parent', '_top'],
  'img:loading': ['eager', 'lazy'],
  autoComplete: ['on', 'off'],
}
