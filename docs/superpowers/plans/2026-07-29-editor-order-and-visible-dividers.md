# Editor Order and Visible Dividers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Переставить редакторы в порядок `HTML → JavaScript → CSS` и сделать оба вертикальных разделителя заметными на широком экране.

**Architecture:** `EditorGrid` меняет только порядок отображения и преобразует массив ширин между существующим порядком хранения `HTML, CSS, JavaScript` и новым визуальным порядком `HTML, JavaScript, CSS`. Существующий `ResizablePanelGroup` остаётся единственным владельцем resize-логики; CSS меняет только вид индикатора.

**Tech Stack:** React 19, Vitest, Testing Library, CSS Grid, Vite.

## Global Constraints

- На экранах шире 899 px порядок панелей: `HTML → JavaScript → CSS`.
- На экранах шириной до 899 px сохраняются вкладки; три панели одновременно не показываются.
- Формат `editorWidths` не меняется и остаётся `HTML, CSS, JavaScript`.
- Интерактивная область каждого разделителя остаётся 12 px.
- Нижний ряд предпросмотра и вывода не изменяется.
- Новые зависимости не добавляются.

---

### Task 1: Порядок редакторов, ширины и локализованные подписи

**Files:**
- Modify: `react-js-playground/src/editor/EditorGrid.jsx`
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx`
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`

**Interfaces:**
- Consumes: `editorWidths: [html, css, javascript]`.
- Produces: визуальный порядок `[html, javascript, css]`; `onEditorWidthsChange` по-прежнему получает `[html, css, javascript]`.
- Produces: i18n-ключи `layout.resizeHtmlJavaScript` и `layout.resizeJavaScriptCss`.

- [ ] **Step 1: Написать падающие компонентные тесты**

В `EditorGrid.test.jsx` изменить подписи и добавить проверки порядка:

```jsx
resizeEditors: [
  'Resize HTML and JavaScript',
  'Resize JavaScript and CSS',
],
```

```jsx
it('renders editors in HTML, JavaScript, CSS order', () => {
  render(<EditorGrid {...props} />)

  expect(screen.getAllByRole('tabpanel').map((panel) =>
    panel.getAttribute('data-language')))
    .toEqual(['html', 'javascript', 'css'])
})
```

В тесте разделителей ожидать:

```jsx
expect(handles[0]).toHaveAccessibleName('Resize HTML and JavaScript')
expect(handles[1]).toHaveAccessibleName('Resize JavaScript and CSS')
expect(panels).toHaveStyle({
  '--panel-columns':
    'minmax(240px, 33.3fr) 12px minmax(240px, 33.4fr) 12px minmax(240px, 33.3fr)',
})
```

Тест преобразования ширин должен использовать:

```jsx
editorWidths={[20, 30, 50]}
```

и проверять:

```jsx
fireEvent.keyDown(handles[0], { key: 'ArrowRight' })
expect(onEditorWidthsChange).toHaveBeenLastCalledWith([21, 30, 49])

fireEvent.keyDown(handles[1], { key: 'ArrowLeft', shiftKey: true })
expect(onEditorWidthsChange).toHaveBeenLastCalledWith([20, 35, 45])
```

В тесте клавиатурных вкладок ожидать переходы
`HTML → JavaScript → CSS`, а в `App.test.jsx` заменить доступные имена
верхних разделителей новыми.

- [ ] **Step 2: Запустить тесты и подтвердить RED**

Run:

```powershell
cd react-js-playground
npm test -- src/editor/EditorGrid.test.jsx src/App.test.jsx
```

Expected: FAIL — текущий порядок равен `HTML, CSS, JavaScript`, старые подписи
не найдены, а callback ширины возвращает визуальный порядок без обратного
преобразования.

- [ ] **Step 3: Реализовать минимальное преобразование порядка**

В `EditorGrid.jsx` определить:

```jsx
const editorLanguages = ['html', 'javascript', 'css']

function widthsForDisplay([html, css, javascript]) {
  return [html, javascript, css]
}

function widthsForStorage([html, javascript, css]) {
  return [html, css, javascript]
}
```

Передать в `ResizablePanelGroup`:

```jsx
widths={widthsForDisplay(editorWidths)}
minimumWidths={EDITOR_MIN_WIDTHS}
defaultWidths={widthsForDisplay(DEFAULT_EDITOR_WIDTHS)}
labels={labels.resizeEditors}
onChange={(displayWidths) => {
  onEditorWidthsChange(widthsForStorage(displayWidths))
}}
```

В `i18n.js` заменить старые ключи:

```js
'layout.resizeHtmlJavaScript': 'Изменить ширину HTML и JavaScript',
'layout.resizeJavaScriptCss': 'Изменить ширину JavaScript и CSS',
```

```js
'layout.resizeHtmlJavaScript': 'Resize HTML and JavaScript',
'layout.resizeJavaScriptCss': 'Resize JavaScript and CSS',
```

В `App.jsx` передать новые ключи:

```jsx
resizeEditors: [
  t(project.language, 'layout.resizeHtmlJavaScript'),
  t(project.language, 'layout.resizeJavaScriptCss'),
],
```

Обновить точные ожидания в `i18n.test.js` и `App.test.jsx`.

- [ ] **Step 4: Запустить сфокусированные тесты и подтвердить GREEN**

Run:

```powershell
npm test -- src/editor/EditorGrid.test.jsx src/i18n/i18n.test.js src/App.test.jsx
```

Expected: PASS.

- [ ] **Step 5: Сделать коммит**

```powershell
git add -- react-js-playground/src/editor/EditorGrid.jsx react-js-playground/src/editor/EditorGrid.test.jsx react-js-playground/src/App.jsx react-js-playground/src/App.test.jsx react-js-playground/src/i18n/i18n.js react-js-playground/src/i18n/i18n.test.js
git commit -m "feat: перенести JavaScript между HTML и CSS"
```

### Task 2: Постоянно видимые вертикальные индикаторы

**Files:**
- Modify: `react-js-playground/src/App.css`
- Modify: `react-js-playground/src/App.styles.test.js`

**Interfaces:**
- Consumes: существующий `.vertical-resize-handle` шириной 12 px.
- Produces: постоянно видимый индикатор между редакторами; hover, focus и dragging используют акцентное состояние.

- [ ] **Step 1: Написать падающий CSS-тест**

В `App.styles.test.js` заменить проверку размера индикатора на:

```js
expect(appCss).toMatch(
  /\.editor-grid__panels \.vertical-resize-handle span\s*\{[^}]*width:\s*3px[^}]*height:\s*calc\(100%\s*-\s*24px\)[^}]*background:\s*var\(--text-muted\)/,
)
```

И добавить проверку усиления:

```js
expect(appCss).toMatch(
  /\.editor-grid__panels \.vertical-resize-handle:hover span,\s*\.editor-grid__panels \.vertical-resize-handle:focus-visible span,\s*\.editor-grid__panels \.vertical-resize-handle--dragging span\s*\{[^}]*width:\s*5px[^}]*background:\s*var\(--accent\)/,
)
```

- [ ] **Step 2: Запустить тест и подтвердить RED**

Run:

```powershell
npm test -- src/App.styles.test.js
```

Expected: FAIL — текущий индикатор имеет размер `4px × 52px` и использует
`var(--border-strong)`.

- [ ] **Step 3: Реализовать заметный индикатор**

В `App.css` оставить общий стиль разделителей нижнего ряда без изменений и
добавить более заметный стиль только для верхней группы редакторов:

```css
.editor-grid__panels .vertical-resize-handle span {
  width: 3px;
  height: calc(100% - 24px);
  min-height: 96px;
  border-radius: 999px;
  background: var(--text-muted);
  box-shadow: 0 0 0 1px rgba(170, 180, 205, 0.08);
  transition:
    width 140ms ease,
    background-color 140ms ease,
    box-shadow 140ms ease;
}
```

Добавить scoped hover/focus и dragging, которые перекрывают общий стиль:

```css
.editor-grid__panels .vertical-resize-handle:hover span,
.editor-grid__panels .vertical-resize-handle:focus-visible span,
.editor-grid__panels .vertical-resize-handle--dragging span {
  width: 5px;
  height: calc(100% - 24px);
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.16);
}
```

Мобильное правило `.vertical-resize-handle { display: none; }` оставить без
изменений.

- [ ] **Step 4: Запустить CSS-тест и подтвердить GREEN**

Run:

```powershell
npm test -- src/App.styles.test.js
```

Expected: PASS.

- [ ] **Step 5: Сделать коммит**

```powershell
git add -- react-js-playground/src/App.css react-js-playground/src/App.styles.test.js
git commit -m "style: сделать разделители редакторов заметнее"
```

### Task 3: Полная проверка, ручной просмотр и интеграция

**Files:**
- Verify only: `react-js-playground`

**Interfaces:**
- Consumes: завершённые Task 1 и Task 2.
- Produces: проверенную ветку, объединённую с `main` и отправленную в `origin/main`.

- [ ] **Step 1: Запустить полный набор автоматических проверок**

Run:

```powershell
cd react-js-playground
npm test
npm run lint
npm run build
cd ..
git diff --check main..HEAD
git status --short --branch
```

Expected: 0 failed tests, lint exits 0, Vite build exits 0, diff check has no
output, working tree is clean. Допустимы существующие предупреждения о Node
20.18 и размере bundle.

- [ ] **Step 2: Проверить широкую компоновку в браузере**

Открыть `http://127.0.0.1:5173/` при ширине 1440 px и подтвердить:

- порядок панелей `HTML → JavaScript → CSS`;
- видны два вертикальных индикатора;
- изменение первого разделителя затрагивает только HTML и JavaScript;
- изменение второго затрагивает только JavaScript и CSS;
- после перезагрузки ширины сохраняются.

- [ ] **Step 3: Проверить мобильную компоновку**

При ширине 899 px и меньше подтвердить:

- одновременно видна одна панель;
- вкладки идут `HTML → JavaScript → CSS`;
- вертикальные разделители скрыты;
- нижняя компоновка не изменилась.

- [ ] **Step 4: Провести read-only ревью изменений**

Проверить диапазон от `8438aa3` до текущего HEAD на соответствие
`docs/superpowers/specs/2026-07-29-editor-order-and-visible-dividers-design.md`.
Critical и Important findings должны быть исправлены до интеграции.

- [ ] **Step 5: Объединить с main и отправить в GitHub**

Из корня обычного репозитория:

```powershell
git checkout main
git pull --ff-only origin main
git merge --no-ff codex/resizable-panel-widths -m "merge: добавить настраиваемые панели редакторов"
cd react-js-playground
npm test
cd ..
git push origin main
```

Expected: merge succeeds, тесты на объединённом результате проходят,
`origin/main` обновлён.
