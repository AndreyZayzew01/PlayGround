import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
} from '../layout/panelWidths.js'
import { WORKSPACE_MODE_WEB } from './workspaceMode.js'

export function createDefaultProject(language) {
  const isRussian = language === 'ru'
  return {
    version: 2,
    html: isRussian
      ? '<main class="welcome">\n  <h1>Привет, Playground!</h1>\n  <button id="hello">Нажми меня</button>\n</main>'
      : '<main class="welcome">\n  <h1>Hello, Playground!</h1>\n  <button id="hello">Click me</button>\n</main>',
    css: '.welcome {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  font-family: system-ui, sans-serif;\n}\n\nbutton {\n  padding: 0.75rem 1rem;\n}',
    javascript: isRussian
      ? "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('Привет!')\n})"
      : "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('Hello!')\n})",
    language,
    autoRun: true,
    autoFormat: false,
    workspaceMode: WORKSPACE_MODE_WEB,
    activeEditor: 'html',
    splitRatio: 55,
    editorWidths: [...DEFAULT_EDITOR_WIDTHS],
    previewWidth: DEFAULT_PREVIEW_WIDTH,
    reactProject: null,
  }
}
