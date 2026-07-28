# Resizable Panel Widths Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить сохраняемую регулировку ширины трёх редакторов и нижних панелей с помощью доступных вертикальных разделителей.

**Architecture:** Чистый модуль `panelWidths.js` рассчитывает и ограничивает доли панелей. Переиспользуемая пара `VerticalResizeHandle` + `ResizablePanelGroup` управляет Pointer Events, клавиатурой, ARIA и изменением ширины контейнера; `EditorGrid` и `App` только связывают её с состоянием проекта.

**Tech Stack:** React 19, CSS Grid, Pointer Events, ResizeObserver, Vitest, Testing Library, ESLint, Vite.

## Global Constraints

- Вертикальные разделители отображаются только на экранах шире 899 px.
- Минимальная ширина каждого редактора — 240 px.
- Минимальная ширина предпросмотра — 360 px.
- Минимальная ширина панели вывода — 280 px.
- Стандартные ширины редакторов — `33.3:33.3:33.4`.
- Стандартное соотношение нижнего ряда — `67.3:32.7`.
- `ArrowLeft` и `ArrowRight` изменяют ширину на 1 процентный пункт.
- С модификатором `Shift` шаг равен 5 процентным пунктам.
- Двойной щелчок сбрасывает соответствующий ряд.
- Настройки сохраняются в существующем проекте версии 1 без изменения ключа localStorage.
- Повреждённые настройки ширины не должны приводить к потере кода.
- Существующая регулировка высоты через `splitRatio` остаётся независимой.
- Новые npm-зависимости не добавляются.

---

## File Structure

- Create: `react-js-playground/src/layout/panelWidths.js` — константы, нормализация, ограничения и расчёт соседних долей.
- Create: `react-js-playground/src/layout/panelWidths.test.js` — модульные тесты расчётов.
- Create: `react-js-playground/src/layout/VerticalResizeHandle.jsx` — доступный разделитель и жизненный цикл Pointer Events.
- Create: `react-js-playground/src/layout/VerticalResizeHandle.test.jsx` — тесты указателя, клавиатуры, сброса и потери захвата.
- Create: `react-js-playground/src/layout/ResizablePanelGroup.jsx` — CSS Grid-группа, связывающая панели с разделителями и ResizeObserver.
- Create: `react-js-playground/src/layout/ResizablePanelGroup.test.jsx` — интеграционные тесты изменения соседних панелей.
- Modify: `react-js-playground/src/project/defaultProject.js` — стандартные `editorWidths` и `previewWidth`.
- Modify: `react-js-playground/src/project/projectStorage.js` — совместимая нормализация новых полей.
- Modify: `react-js-playground/src/project/projectStorage.test.js` — миграция и восстановление повреждённых ширин.
- Modify: `react-js-playground/src/editor/EditorGrid.jsx` — верхняя `ResizablePanelGroup`.
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx` — разделители, изменение ширины и сброс.
- Modify: `react-js-playground/src/i18n/i18n.js` — русские и английские ARIA-подписи.
- Modify: `react-js-playground/src/i18n/i18n.test.js` — проверка новых переводов.
- Modify: `react-js-playground/src/App.jsx` — состояние ширины и нижняя `ResizablePanelGroup`.
- Modify: `react-js-playground/src/App.test.jsx` — сохранение, клавиатура, pointer resize и независимость высоты.
- Modify: `react-js-playground/src/App.css` — внешний вид, desktop-grid и мобильное отключение.
- Modify: `react-js-playground/src/App.styles.test.js` — регрессионные проверки CSS.

---

### Task 1: Чистая математика ширины панелей

**Files:**
- Create: `react-js-playground/src/layout/panelWidths.js`
- Create: `react-js-playground/src/layout/panelWidths.test.js`

**Interfaces:**
- Produces: `DEFAULT_EDITOR_WIDTHS: readonly number[]`
- Produces: `DEFAULT_PREVIEW_WIDTH: number`
- Produces: `EDITOR_MIN_WIDTHS: readonly number[]`
- Produces: `OUTPUT_MIN_WIDTHS: readonly number[]`
- Produces: `RESIZE_HANDLE_WIDTH: number`
- Produces: `normalizeWidths(value, defaults): number[]`
- Produces: `normalizePreviewWidth(value): number`
- Produces: `getAvailablePanelWidth(containerWidth, handleCount): number`
- Produces: `constrainWidths(widths, minimumPixels, availableWidth): number[]`
- Produces: `resizeAdjacentWidths(startWidths, pairIndex, deltaPercent, minimumPixels, availableWidth): number[]`
- Produces: `getSeparatorValue(widths, pairIndex): number`
- Produces: `widthsEqual(left, right): boolean`

- [ ] **Step 1: Write failing unit tests**

Create `react-js-playground/src/layout/panelWidths.test.js`:

```js
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
  constrainWidths,
  getAvailablePanelWidth,
  getSeparatorValue,
  normalizePreviewWidth,
  normalizeWidths,
  resizeAdjacentWidths,
  widthsEqual,
} from './panelWidths.js'

describe('panel width calculations', () => {
  it('normalizes valid widths to an exact total of 100', () => {
    expect(normalizeWidths([2, 3, 5], DEFAULT_EDITOR_WIDTHS))
      .toEqual([20, 30, 50])
  })

  it.each([
    [null],
    [[50, 50]],
    [[0, 50, 50]],
    [[Number.NaN, 50, 50]],
    [[Number.POSITIVE_INFINITY, 20, 30]],
  ])('falls back for invalid widths: %j', (value) => {
    expect(normalizeWidths(value, DEFAULT_EDITOR_WIDTHS))
      .toEqual(DEFAULT_EDITOR_WIDTHS)
  })

  it.each([
    [undefined, DEFAULT_PREVIEW_WIDTH],
    [Number.NaN, DEFAULT_PREVIEW_WIDTH],
    [-1, DEFAULT_PREVIEW_WIDTH],
    [100, DEFAULT_PREVIEW_WIDTH],
    [62.345, 62.3],
  ])('normalizes preview width %s to %s', (value, expected) => {
    expect(normalizePreviewWidth(value)).toBe(expected)
  })

  it('subtracts fixed handles from the measurable panel width', () => {
    expect(getAvailablePanelWidth(1200, 2)).toBe(1176)
    expect(getAvailablePanelWidth(10, 2)).toBe(0)
  })

  it('constrains narrow panels while preserving a total of 100', () => {
    const result = constrainWidths([10, 45, 45], [240, 240, 240], 960)
    expect(result[0]).toBe(25)
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(100)
  })

  it('changes only the selected adjacent pair', () => {
    const result = resizeAdjacentWidths(
      [33.3, 33.3, 33.4],
      0,
      10,
      [240, 240, 240],
      1200,
    )
    expect(result).toEqual([43.3, 23.3, 33.4])
  })

  it('stops an adjacent resize at both minimum widths', () => {
    expect(resizeAdjacentWidths(
      [33.3, 33.3, 33.4],
      1,
      50,
      [240, 240, 240],
      1200,
    )).toEqual([33.3, 46.7, 20])
  })

  it('reports cumulative separator positions and stable equality', () => {
    expect(getSeparatorValue([33.3, 33.3, 33.4], 0)).toBe(33.3)
    expect(getSeparatorValue([33.3, 33.3, 33.4], 1)).toBe(66.6)
    expect(widthsEqual([33.3, 33.3, 33.4], [33.3, 33.3, 33.4])).toBe(true)
    expect(widthsEqual([33.3, 33.3, 33.4], [33.4, 33.2, 33.4])).toBe(false)
  })
})
```

- [ ] **Step 2: Run the focused test and verify failure**

Run from `react-js-playground`:

```powershell
npm test -- src/layout/panelWidths.test.js
```

Expected: FAIL because `src/layout/panelWidths.js` does not exist.

- [ ] **Step 3: Implement the pure calculation module**

Create `react-js-playground/src/layout/panelWidths.js`:

```js
export const DEFAULT_EDITOR_WIDTHS = Object.freeze([33.3, 33.3, 33.4])
export const DEFAULT_PREVIEW_WIDTH = 67.3
export const EDITOR_MIN_WIDTHS = Object.freeze([240, 240, 240])
export const OUTPUT_MIN_WIDTHS = Object.freeze([360, 280])
export const RESIZE_HANDLE_WIDTH = 12

const round = (value) => Math.round(value * 10) / 10
const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value))

export function widthsEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

export function normalizeWidths(value, defaults) {
  if (
    !Array.isArray(value) ||
    value.length !== defaults.length ||
    value.some((width) => !Number.isFinite(width) || width <= 0)
  ) {
    return [...defaults]
  }
  const total = value.reduce((sum, width) => sum + width, 0)
  const normalized = value.map((width) => round((width / total) * 100))
  normalized[normalized.length - 1] = round(
    100 - normalized.slice(0, -1).reduce((sum, width) => sum + width, 0),
  )
  return normalized
}

export function normalizePreviewWidth(value) {
  return Number.isFinite(value) && value > 0 && value < 100
    ? round(value)
    : DEFAULT_PREVIEW_WIDTH
}

export function getAvailablePanelWidth(containerWidth, handleCount) {
  return Math.max(0, containerWidth - handleCount * RESIZE_HANDLE_WIDTH)
}

function minimumPercentages(minimumPixels, availableWidth) {
  if (availableWidth <= 0) return minimumPixels.map(() => 0)
  return minimumPixels.map((pixels) => (pixels / availableWidth) * 100)
}

export function constrainWidths(widths, minimumPixels, availableWidth) {
  const normalized = normalizeWidths(widths, widths)
  const minimums = minimumPercentages(minimumPixels, availableWidth)
  const minimumTotal = minimums.reduce((sum, width) => sum + width, 0)
  if (availableWidth <= 0 || minimumTotal >= 100) return normalized

  const extras = normalized.map((width, index) =>
    Math.max(0, width - minimums[index]))
  const extrasTotal = extras.reduce((sum, width) => sum + width, 0)
  const remaining = 100 - minimumTotal
  const constrained = minimums.map((minimum, index) =>
    minimum + (extrasTotal > 0
      ? (extras[index] / extrasTotal) * remaining
      : remaining / minimums.length))
  return normalizeWidths(constrained, normalized)
}

export function resizeAdjacentWidths(
  startWidths,
  pairIndex,
  deltaPercent,
  minimumPixels,
  availableWidth,
) {
  const widths = constrainWidths(startWidths, minimumPixels, availableWidth)
  const minimums = minimumPercentages(minimumPixels, availableWidth)
  const pairTotal = widths[pairIndex] + widths[pairIndex + 1]
  const nextLeft = clamp(
    widths[pairIndex] + deltaPercent,
    minimums[pairIndex],
    pairTotal - minimums[pairIndex + 1],
  )
  const result = [...widths]
  result[pairIndex] = round(nextLeft)
  result[pairIndex + 1] = round(pairTotal - result[pairIndex])
  return normalizeWidths(result, widths)
}

export function getSeparatorValue(widths, pairIndex) {
  return round(
    widths
      .slice(0, pairIndex + 1)
      .reduce((sum, width) => sum + width, 0),
  )
}
```

- [ ] **Step 4: Run focused tests**

Run:

```powershell
npm test -- src/layout/panelWidths.test.js
```

Expected: 8 tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/layout/panelWidths.js src/layout/panelWidths.test.js
git commit -m "feat: добавить расчёт ширины панелей"
```

---

### Task 2: Совместимое хранение ширины

**Files:**
- Modify: `react-js-playground/src/project/defaultProject.js:1-16`
- Modify: `react-js-playground/src/project/projectStorage.js:1-43`
- Modify: `react-js-playground/src/project/projectStorage.test.js:1-43`

**Interfaces:**
- Consumes: `DEFAULT_EDITOR_WIDTHS`, `DEFAULT_PREVIEW_WIDTH`, `normalizeWidths`, `normalizePreviewWidth`.
- Produces: `project.editorWidths: number[]`.
- Produces: `project.previewWidth: number`.

- [ ] **Step 1: Add failing migration and corruption tests**

Add imports and these cases to `projectStorage.test.js`:

```js
import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
} from '../layout/panelWidths.js'

it('migrates a version 1 project without width settings', () => {
  const legacy = createDefaultProject('en')
  delete legacy.editorWidths
  delete legacy.previewWidth
  legacy.html = '<main>Keep me</main>'
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

  const result = loadProject(window.localStorage, 'en-US')

  expect(result.recovered).toBe(false)
  expect(result.project.html).toBe('<main>Keep me</main>')
  expect(result.project.editorWidths).toEqual(DEFAULT_EDITOR_WIDTHS)
  expect(result.project.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH)
})

it('repairs only damaged width settings', () => {
  const project = {
    ...createDefaultProject('en'),
    html: '<main>Keep me</main>',
    editorWidths: [Number.NaN, 40, 60],
    previewWidth: 140,
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project))

  const result = loadProject(window.localStorage, 'en-US')

  expect(result.recovered).toBe(false)
  expect(result.project.html).toBe('<main>Keep me</main>')
  expect(result.project.editorWidths).toEqual(DEFAULT_EDITOR_WIDTHS)
  expect(result.project.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH)
})
```

- [ ] **Step 2: Run storage tests and verify failure**

Run:

```powershell
npm test -- src/project/projectStorage.test.js
```

Expected: FAIL because defaults and loader do not provide the new fields.

- [ ] **Step 3: Add defaults and backward-compatible normalization**

Import the constants in `defaultProject.js` and add these fields after `splitRatio`:

```js
import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
} from '../layout/panelWidths.js'

editorWidths: [...DEFAULT_EDITOR_WIDTHS],
previewWidth: DEFAULT_PREVIEW_WIDTH,
```

Import calculation helpers in `projectStorage.js`:

```js
import {
  DEFAULT_EDITOR_WIDTHS,
  normalizePreviewWidth,
  normalizeWidths,
} from '../layout/panelWidths.js'
```

Keep `isProject` focused on the existing required version-1 fields. In the successful `loadProject` branch, return:

```js
project: {
  ...saved,
  splitRatio: normalizeSplitRatio(saved.splitRatio),
  editorWidths: normalizeWidths(
    saved.editorWidths,
    DEFAULT_EDITOR_WIDTHS,
  ),
  previewWidth: normalizePreviewWidth(saved.previewWidth),
},
```

- [ ] **Step 4: Run storage and full project tests**

Run:

```powershell
npm test -- src/project/projectStorage.test.js
npm test -- src/project
```

Expected: all project storage tests PASS; no stored code is removed.

- [ ] **Step 5: Commit**

```powershell
git add src/project/defaultProject.js src/project/projectStorage.js src/project/projectStorage.test.js
git commit -m "feat: сохранять ширину панелей проекта"
```

---

### Task 3: Доступная переиспользуемая группа разделителей

**Files:**
- Create: `react-js-playground/src/layout/VerticalResizeHandle.jsx`
- Create: `react-js-playground/src/layout/VerticalResizeHandle.test.jsx`
- Create: `react-js-playground/src/layout/ResizablePanelGroup.jsx`
- Create: `react-js-playground/src/layout/ResizablePanelGroup.test.jsx`
- Modify: `react-js-playground/src/App.css`

**Interfaces:**
- Consumes: functions and constants from `panelWidths.js`.
- Produces: `VerticalResizeHandle({ label, value, minimum, maximum, onResizeStart, onResize, onResizeEnd, onStep, onReset })`.
- Produces: `ResizablePanelGroup({ className, widths, minimumWidths, defaultWidths, labels, onChange, children })`.

- [ ] **Step 1: Write failing handle tests**

Create `VerticalResizeHandle.test.jsx` with this exact content:

```jsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { VerticalResizeHandle } from './VerticalResizeHandle.jsx'

function createProps(overrides = {}) {
  return {
    label: 'Resize HTML and CSS',
    value: 33.3,
    minimum: 20,
    maximum: 46.6,
    onResizeStart: vi.fn(),
    onResize: vi.fn(),
    onResizeEnd: vi.fn(),
    onStep: vi.fn(),
    onReset: vi.fn(),
    ...overrides,
  }
}

function dispatchPointerEvent(element, type, init) {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: init.button ?? 0,
    clientX: init.clientX,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  fireEvent(element, event)
}

describe('VerticalResizeHandle', () => {
  it('exposes vertical separator semantics and keyboard steps', () => {
    const onStep = vi.fn()
    const props = createProps({ onStep })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator', { name: props.label })

    expect(handle).toHaveAttribute('aria-orientation', 'vertical')
    expect(handle).toHaveAttribute('aria-valuenow', '33.3')
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
    expect(onStep).toHaveBeenNthCalledWith(1, -1)
    expect(onStep).toHaveBeenNthCalledWith(2, 5)
  })

  it('reports cumulative pointer movement and safe completion', () => {
    const onResize = vi.fn()
    const onResizeEnd = vi.fn()
    const props = createProps({ onResize, onResizeEnd })
    render(
      <VerticalResizeHandle
        {...props}
      />,
    )
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)
    handle.releasePointerCapture = vi.fn()

    dispatchPointerEvent(handle, 'pointerdown', {
      pointerId: 7,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'pointermove', {
      pointerId: 7,
      clientX: 460,
    })
    dispatchPointerEvent(handle, 'pointerup', {
      pointerId: 7,
      clientX: 460,
    })

    expect(onResize).toHaveBeenCalledWith(60)
    expect(onResizeEnd).toHaveBeenCalledOnce()
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(7)
  })

  it('resets on double click and clears a lost capture', () => {
    const onResize = vi.fn()
    const onReset = vi.fn()
    const props = createProps({ onResize, onReset })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()

    fireEvent.doubleClick(handle)
    expect(onReset).toHaveBeenCalled()

    dispatchPointerEvent(handle, 'pointerdown', {
      pointerId: 8,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'lostpointercapture', {
      pointerId: 8,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'pointermove', {
      pointerId: 8,
      clientX: 460,
    })
    expect(onResize).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Write failing panel-group integration tests**

Create `ResizablePanelGroup.test.jsx`:

```jsx
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResizablePanelGroup } from './ResizablePanelGroup.jsx'

function dispatchPointerEvent(element, type, init) {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: init.button ?? 0,
    clientX: init.clientX,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  fireEvent(element, event)
}

function renderGroup(onChange = vi.fn()) {
  const view = render(
    <ResizablePanelGroup
      className="test-group"
      widths={[33.3, 33.3, 33.4]}
      minimumWidths={[240, 240, 240]}
      defaultWidths={[33.3, 33.3, 33.4]}
      labels={['Resize first pair', 'Resize second pair']}
      onChange={onChange}
    >
      <section>HTML</section>
      <section>CSS</section>
      <section>JavaScript</section>
    </ResizablePanelGroup>,
  )
  const group = view.container.querySelector('.test-group')
  vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({
    bottom: 400,
    height: 300,
    left: 0,
    right: 1224,
    top: 100,
    width: 1224,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  })
  return { ...view, group, onChange }
}

describe('ResizablePanelGroup', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('changes only the pair next to the dragged handle', () => {
    const { onChange } = renderGroup()
    const firstHandle = screen.getAllByRole('separator')[0]
    firstHandle.setPointerCapture = vi.fn()
    firstHandle.hasPointerCapture = vi.fn(() => false)

    dispatchPointerEvent(firstHandle, 'pointerdown', {
      pointerId: 7,
      clientX: 400,
    })
    dispatchPointerEvent(firstHandle, 'pointermove', {
      pointerId: 7,
      clientX: 520,
    })

    expect(onChange).toHaveBeenLastCalledWith([43.3, 23.3, 33.4])
  })

  it('uses a five-point keyboard step and resets the whole row', () => {
    const { onChange } = renderGroup()
    const secondHandle = screen.getAllByRole('separator')[1]

    fireEvent.keyDown(secondHandle, { key: 'ArrowRight', shiftKey: true })
    expect(onChange).toHaveBeenLastCalledWith([33.3, 38.3, 28.4])

    fireEvent.doubleClick(secondHandle)
    expect(onChange).toHaveBeenLastCalledWith([33.3, 33.3, 33.4])
  })

  it('reapplies pixel minimums when the container changes size', () => {
    let resizeCallback
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) {
        resizeCallback = callback
      }
      observe() {}
      disconnect() {}
    })
    const onChange = vi.fn()
    const view = render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    const group = view.container.querySelector('.test-group')
    vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({
      bottom: 400,
      height: 300,
      left: 0,
      right: 984,
      top: 100,
      width: 984,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })

    resizeCallback()

    expect(onChange).toHaveBeenLastCalledWith([25, 37.5, 37.5])
  })
})
```

- [ ] **Step 3: Run both tests and verify failure**

Run:

```powershell
npm test -- src/layout/VerticalResizeHandle.test.jsx src/layout/ResizablePanelGroup.test.jsx
```

Expected: FAIL because both React modules are missing.

- [ ] **Step 4: Implement `VerticalResizeHandle`**

The component must:

```jsx
import { useRef } from 'react'
import PropTypes from 'prop-types'

export function VerticalResizeHandle({
  label,
  value,
  minimum,
  maximum,
  onResizeStart,
  onResize,
  onResizeEnd,
  onStep,
  onReset,
}) {
  const dragRef = useRef(null)

  function finishPointer(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    onResizeEnd()
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        // The browser may release capture between the check and this call.
      }
    }
  }

  return (
    <div
      className="vertical-resize-handle"
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={Math.round(minimum * 10) / 10}
      aria-valuemax={Math.round(maximum * 10) / 10}
      aria-valuenow={Math.round(value * 10) / 10}
      tabIndex={0}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        onStep(direction * (event.shiftKey ? 5 : 1))
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        dragRef.current = { pointerId: event.pointerId, startX: event.clientX }
        onResizeStart()
        event.currentTarget.setPointerCapture?.(event.pointerId)
        event.preventDefault()
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        if (drag?.pointerId === event.pointerId) {
          onResize(event.clientX - drag.startX)
        }
      }}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          dragRef.current = null
          onResizeEnd()
        }
      }}
    >
      <span aria-hidden="true" />
    </div>
  )
}

VerticalResizeHandle.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  minimum: PropTypes.number.isRequired,
  maximum: PropTypes.number.isRequired,
  onResizeStart: PropTypes.func.isRequired,
  onResize: PropTypes.func.isRequired,
  onResizeEnd: PropTypes.func.isRequired,
  onStep: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
}
```

- [ ] **Step 5: Implement `ResizablePanelGroup`**

Create `ResizablePanelGroup.jsx`:

```jsx
import { Children, useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import {
  RESIZE_HANDLE_WIDTH,
  constrainWidths,
  getAvailablePanelWidth,
  getSeparatorValue,
  normalizeWidths,
  resizeAdjacentWidths,
  widthsEqual,
} from './panelWidths.js'
import { VerticalResizeHandle } from './VerticalResizeHandle.jsx'

const sumThrough = (widths, index) =>
  index < 0 ? 0 : getSeparatorValue(widths, index)

export function ResizablePanelGroup({
  className,
  widths,
  minimumWidths,
  defaultWidths,
  labels,
  onChange,
  children,
}) {
  const containerRef = useRef(null)
  const dragWidthsRef = useRef(null)
  const [measuredWidth, setMeasuredWidth] = useState(0)
  const panels = Children.toArray(children)
  const normalizedWidths = normalizeWidths(widths, defaultWidths)
  const handleCount = panels.length - 1
  const columns = normalizedWidths
    .map((width, index) =>
      `minmax(${minimumWidths[index]}px, ${width}fr)`)
    .join(` ${RESIZE_HANDLE_WIDTH}px `)

  function availableWidth() {
    const containerWidth =
      containerRef.current?.getBoundingClientRect().width ?? 0
    return getAvailablePanelWidth(containerWidth, handleCount)
  }

  function resizeFrom(startWidths, pairIndex, deltaPercent) {
    onChange(resizeAdjacentWidths(
      startWidths,
      pairIndex,
      deltaPercent,
      minimumWidths,
      availableWidth(),
    ))
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    const syncConstraints = () => {
      const available = availableWidth()
      setMeasuredWidth(available)
      const next = constrainWidths(
        normalizedWidths,
        minimumWidths,
        available,
      )
      if (!widthsEqual(next, normalizedWidths)) onChange(next)
    }
    syncConstraints()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(syncConstraints)
    observer.observe(container)
    return () => observer.disconnect()
  }, [minimumWidths, normalizedWidths, onChange])

  const content = []
  panels.forEach((panel, pairIndex) => {
    content.push(panel)
    if (pairIndex >= handleCount) return

    const currentWidth = measuredWidth || availableWidth()
    const minimums = minimumWidths.map((pixels) =>
      currentWidth > 0 ? (pixels / currentWidth) * 100 : 0)
    const value = getSeparatorValue(normalizedWidths, pairIndex)
    const minimum =
      sumThrough(normalizedWidths, pairIndex - 1) + minimums[pairIndex]
    const maximum =
      sumThrough(normalizedWidths, pairIndex + 1) -
      minimums[pairIndex + 1]

    content.push(
      <VerticalResizeHandle
        key={`resize-${pairIndex}`}
        label={labels[pairIndex]}
        value={value}
        minimum={minimum}
        maximum={maximum}
        onResizeStart={() => {
          dragWidthsRef.current = [...normalizedWidths]
        }}
        onResize={(deltaX) => {
          const measured = availableWidth()
          if (measured <= 0 || !dragWidthsRef.current) return
          resizeFrom(
            dragWidthsRef.current,
            pairIndex,
            (deltaX / measured) * 100,
          )
        }}
        onResizeEnd={() => {
          dragWidthsRef.current = null
        }}
        onStep={(deltaPercent) => {
          resizeFrom(normalizedWidths, pairIndex, deltaPercent)
        }}
        onReset={() => onChange([...defaultWidths])}
      />,
    )
  })

  return (
    <div
      ref={containerRef}
      className={`resizable-panel-group ${className}`}
      style={{ '--panel-columns': columns }}
    >
      {content}
    </div>
  )
}

ResizablePanelGroup.propTypes = {
  className: PropTypes.string.isRequired,
  widths: PropTypes.arrayOf(PropTypes.number).isRequired,
  minimumWidths: PropTypes.arrayOf(PropTypes.number).isRequired,
  defaultWidths: PropTypes.arrayOf(PropTypes.number).isRequired,
  labels: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  children: PropTypes.node.isRequired,
}
```

- [ ] **Step 6: Run focused tests and lint**

Before running tests, add the minimal functional grid and handle rules to `App.css`:

```css
.resizable-panel-group {
  display: grid;
  grid-template-columns: var(--panel-columns);
  min-width: 0;
  min-height: 0;
}

.vertical-resize-handle {
  display: grid;
  width: 12px;
  min-width: 12px;
  place-items: center;
  cursor: col-resize;
  touch-action: none;
}

.vertical-resize-handle span {
  width: 3px;
  height: 44px;
  border-radius: 999px;
  background: var(--border-strong);
}
```

Run:

```powershell
npm test -- src/layout
npm run lint
```

Expected: all layout tests PASS and ESLint exits with code 0.

- [ ] **Step 7: Commit**

```powershell
git add src/layout src/App.css
git commit -m "feat: добавить доступные разделители панелей"
```

---

### Task 4: Регулируемый верхний ряд редакторов

**Files:**
- Modify: `react-js-playground/src/editor/EditorGrid.jsx:1-99`
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx:1-129`
- Modify: `react-js-playground/src/i18n/i18n.js:1-105`
- Modify: `react-js-playground/src/i18n/i18n.test.js:1-34`
- Modify: `react-js-playground/src/App.jsx:421-451`
- Modify: `react-js-playground/src/App.css:183-204, 652-676`

**Interfaces:**
- Consumes: `ResizablePanelGroup`, `DEFAULT_EDITOR_WIDTHS`, `EDITOR_MIN_WIDTHS`.
- Produces: `EditorGrid` props `editorWidths`, `onEditorWidthsChange`, and `labels.resizeEditors: string[]`.

- [ ] **Step 1: Extend EditorGrid tests first**

Extend the shared `props` object:

```js
editorWidths: [33.3, 33.3, 33.4],
onEditorWidthsChange: vi.fn(),
```

Add to `props.labels`:

```js
resizeEditors: [
  'Resize HTML and CSS',
  'Resize CSS and JavaScript',
],
```

Add these tests:

```jsx
it('renders two localized vertical resize handles', () => {
  const view = render(<EditorGrid {...props} />)
  const handles = screen.getAllByRole('separator')
  const panels = view.container.querySelector('.editor-grid__panels')

  expect(handles).toHaveLength(2)
  expect(handles[0]).toHaveAccessibleName('Resize HTML and CSS')
  expect(handles[1]).toHaveAccessibleName('Resize CSS and JavaScript')
  expect(panels).toHaveStyle({
    '--panel-columns':
      'minmax(240px, 33.3fr) 12px minmax(240px, 33.3fr) 12px minmax(240px, 33.4fr)',
  })
})

it('changes only neighboring editors and resets the whole row', () => {
  const onEditorWidthsChange = vi.fn()
  render(
    <EditorGrid
      {...props}
      onEditorWidthsChange={onEditorWidthsChange}
    />,
  )
  const handles = screen.getAllByRole('separator')

  fireEvent.keyDown(handles[0], { key: 'ArrowRight' })
  expect(onEditorWidthsChange)
    .toHaveBeenLastCalledWith([34.3, 32.3, 33.4])

  fireEvent.keyDown(handles[1], { key: 'ArrowLeft', shiftKey: true })
  expect(onEditorWidthsChange)
    .toHaveBeenLastCalledWith([33.3, 28.3, 38.4])

  fireEvent.doubleClick(handles[0])
  expect(onEditorWidthsChange)
    .toHaveBeenLastCalledWith([33.3, 33.3, 33.4])
})
```

- [ ] **Step 2: Add failing i18n tests**

Assert these keys:

```js
expect(t('ru', 'layout.resizeHtmlCss')).toBe('Изменить ширину HTML и CSS')
expect(t('ru', 'layout.resizeCssJavaScript'))
  .toBe('Изменить ширину CSS и JavaScript')
expect(t('en', 'layout.resizeHtmlCss')).toBe('Resize HTML and CSS')
expect(t('en', 'layout.resizeCssJavaScript'))
  .toBe('Resize CSS and JavaScript')
```

- [ ] **Step 3: Run focused tests and verify failure**

Run:

```powershell
npm test -- src/editor/EditorGrid.test.jsx src/i18n/i18n.test.js
```

Expected: FAIL because EditorGrid does not render vertical separators and translation keys are missing.

- [ ] **Step 4: Integrate `ResizablePanelGroup` in EditorGrid**

Add imports:

```js
import {
  DEFAULT_EDITOR_WIDTHS,
  EDITOR_MIN_WIDTHS,
} from '../layout/panelWidths.js'
import { ResizablePanelGroup } from '../layout/ResizablePanelGroup.jsx'
```

Add `editorWidths` and `onEditorWidthsChange` to the component parameters. Keep the tablist as the first child of `.editor-grid`, then wrap the current `editorLanguages.map(...)` result:

```jsx
<ResizablePanelGroup
  className="editor-grid__panels"
  widths={editorWidths}
  minimumWidths={EDITOR_MIN_WIDTHS}
  defaultWidths={DEFAULT_EDITOR_WIDTHS}
  labels={labels.resizeEditors}
  onChange={onEditorWidthsChange}
>
  {editorLanguages.map((language) => {
    const editorDiagnostics = diagnostics.filter(
      (item) => item.source === language,
    )
    const errorCount = editorDiagnostics.filter(
      (item) => item.severity === 'error',
    ).length
    const editorReveal = reveal?.source === language ? reveal : null

    return (
      <section
        key={language}
        className={`editor-grid__panel${
          activeEditor === language ? ' editor-grid__panel--active' : ''
        }`}
        data-language={language}
        id={`editor-panel-${language}`}
        role="tabpanel"
        aria-labelledby={`editor-tab-${language}`}
        aria-label={labels[language]}
      >
        <header>
          <h2>{labels[language]}</h2>
          <span aria-label={labels.errors[language]}>{errorCount}</span>
          <button type="button" onClick={() => onFormat(language)}>
            {labels.format}
          </button>
        </header>
        <CodeEditor
          language={language}
          interfaceLanguage={project.language}
          value={project[language]}
          onChange={(value) => onCodeChange(language, value)}
          diagnostics={editorDiagnostics}
          reveal={editorReveal}
          onDiagnosticsChange={(source, items) => {
            if (source === language) onDiagnosticsChange(source, items)
          }}
          onFormat={onFormat}
          onRun={onRun}
        />
      </section>
    )
  })}
</ResizablePanelGroup>
```

- [ ] **Step 5: Connect state and translations in App**

Pass these props from `App`:

```jsx
editorWidths={project.editorWidths}
onEditorWidthsChange={(editorWidths) => {
  updateProject((current) => ({ ...current, editorWidths }))
}}
```

Add to the EditorGrid labels:

```js
resizeEditors: [
  t(project.language, 'layout.resizeHtmlCss'),
  t(project.language, 'layout.resizeCssJavaScript'),
],
```

Add exact values to both i18n dictionaries:

```js
'layout.resizeHtmlCss': 'Изменить ширину HTML и CSS',
'layout.resizeCssJavaScript': 'Изменить ширину CSS и JavaScript',
```

```js
'layout.resizeHtmlCss': 'Resize HTML and CSS',
'layout.resizeCssJavaScript': 'Resize CSS and JavaScript',
```

- [ ] **Step 6: Add working desktop and mobile structure CSS**

Replace the desktop `.editor-grid` block and add the panels block:

```css
.editor-grid {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
}

.editor-grid__panels {
  min-height: 0;
}
```

Inside `@media (max-width: 899px)`, replace the current `.editor-grid` mobile columns with:

```css
.editor-grid {
  grid-template-rows: auto minmax(0, 1fr);
}

.editor-grid__panels {
  grid-template-columns: 1fr;
  grid-template-rows: minmax(0, 1fr);
}

.vertical-resize-handle {
  display: none;
}
```

Keep the existing `.editor-grid__panel:not(.editor-grid__panel--active)` rule immediately after these blocks.

- [ ] **Step 7: Run editor, i18n and app tests**

Run:

```powershell
npm test -- src/editor/EditorGrid.test.jsx src/i18n/i18n.test.js src/App.test.jsx
```

Expected: all selected tests PASS, including existing editor tabs and height separator tests.

- [ ] **Step 8: Commit**

```powershell
git add src/editor/EditorGrid.jsx src/editor/EditorGrid.test.jsx src/i18n/i18n.js src/i18n/i18n.test.js src/App.jsx src/App.css
git commit -m "feat: регулировать ширину редакторов"
```

---

### Task 5: Регулируемый нижний ряд и автосохранение

**Files:**
- Modify: `react-js-playground/src/App.jsx:1-18, 474-493`
- Modify: `react-js-playground/src/App.test.jsx:38-55, 180-390`
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`
- Modify: `react-js-playground/src/App.css:334-350, 678-681`

**Interfaces:**
- Consumes: `ResizablePanelGroup`, `DEFAULT_PREVIEW_WIDTH`, `OUTPUT_MIN_WIDTHS`.
- Produces: lower group widths `[project.previewWidth, 100 - project.previewWidth]`.

- [ ] **Step 1: Add failing App tests**

Add `clientX: init.clientX` to the `MouseEvent` options in `dispatchPointerEvent`. Add these tests:

```jsx
it('renders three localized vertical separators', () => {
  seedProject()
  render(<App />)

  expect(screen.getByRole('separator', {
    name: 'Resize HTML and CSS',
  })).toHaveAttribute('aria-orientation', 'vertical')
  expect(screen.getByRole('separator', {
    name: 'Resize CSS and JavaScript',
  })).toHaveAttribute('aria-orientation', 'vertical')
  expect(screen.getByRole('separator', {
    name: 'Resize preview and output',
  })).toHaveAttribute('aria-orientation', 'vertical')
})

it('resizes and resets the preview with keyboard controls', () => {
  seedProject({ previewWidth: 67.3 })
  render(<App />)
  const separator = screen.getByRole('separator', {
    name: 'Resize preview and output',
  })

  fireEvent.keyDown(separator, { key: 'ArrowRight' })
  expect(separator).toHaveAttribute('aria-valuenow', '68.3')

  fireEvent.keyDown(separator, { key: 'ArrowLeft', shiftKey: true })
  expect(separator).toHaveAttribute('aria-valuenow', '63.3')

  fireEvent.doubleClick(separator)
  expect(separator).toHaveAttribute('aria-valuenow', '67.3')
})

it('drags and persists the preview width without changing height', () => {
  seedProject({ splitRatio: 55, previewWidth: 67.3 })
  const setItem = vi.spyOn(Storage.prototype, 'setItem')
  const view = render(<App />)
  const output = view.container.querySelector('.app-output')
  const separator = screen.getByRole('separator', {
    name: 'Resize preview and output',
  })
  vi.spyOn(output, 'getBoundingClientRect').mockReturnValue({
    bottom: 900,
    height: 400,
    left: 0,
    right: 1212,
    top: 500,
    width: 1212,
    x: 0,
    y: 500,
    toJSON: () => ({}),
  })
  separator.setPointerCapture = vi.fn()
  separator.hasPointerCapture = vi.fn(() => false)

  dispatchPointerEvent(separator, 'pointerdown', {
    pointerId: 12,
    clientX: 800,
  })
  dispatchPointerEvent(separator, 'pointermove', {
    pointerId: 12,
    clientX: 860,
  })
  dispatchPointerEvent(separator, 'pointerup', {
    pointerId: 12,
    clientX: 860,
  })

  expect(separator).toHaveAttribute('aria-valuenow', '72.3')
  expect(screen.getByRole('separator', {
    name: 'Resize editors',
  })).toHaveAttribute('aria-valuenow', '55')

  act(() => vi.advanceTimersByTime(300))
  const saved = JSON.parse(setItem.mock.calls.at(-1)[1])
  expect(saved).toMatchObject({
    splitRatio: 55,
    previewWidth: 72.3,
    editorWidths: [33.3, 33.3, 33.4],
  })
})

it('keeps width state unchanged while resizing editor height', () => {
  seedProject({ splitRatio: 55, previewWidth: 67.3 })
  render(<App />)
  const horizontal = screen.getByRole('separator', {
    name: 'Resize editors',
  })
  const vertical = screen.getByRole('separator', {
    name: 'Resize preview and output',
  })

  fireEvent.keyDown(horizontal, { key: 'ArrowDown' })

  expect(horizontal).toHaveAttribute('aria-valuenow', '57')
  expect(vertical).toHaveAttribute('aria-valuenow', '67.3')
})
```

- [ ] **Step 2: Add the final localization test**

```js
expect(t('ru', 'layout.resizePreviewOutput'))
  .toBe('Изменить ширину предпросмотра и вывода')
expect(t('en', 'layout.resizePreviewOutput'))
  .toBe('Resize preview and output')
```

- [ ] **Step 3: Run focused tests and verify failure**

Run:

```powershell
npm test -- src/App.test.jsx src/i18n/i18n.test.js
```

Expected: FAIL because the lower group has no vertical separator.

- [ ] **Step 4: Replace the lower grid wrapper**

Import the layout component and constants. Replace `<div className="app-output">` with:

```jsx
<ResizablePanelGroup
  className="app-output"
  widths={[project.previewWidth, 100 - project.previewWidth]}
  minimumWidths={OUTPUT_MIN_WIDTHS}
  defaultWidths={[
    DEFAULT_PREVIEW_WIDTH,
    100 - DEFAULT_PREVIEW_WIDTH,
  ]}
  labels={[t(project.language, 'layout.resizePreviewOutput')]}
  onChange={([previewWidth]) => {
    updateProject((current) => ({ ...current, previewWidth }))
  }}
>
  <PreviewPane
    run={run}
    onEvent={handlePreviewEvent}
    labels={{
      title: t(project.language, 'preview.title'),
      reload: t(project.language, 'preview.reload'),
      openSeparate: t(project.language, 'preview.openSeparate'),
      close: t(project.language, 'preview.close'),
    }}
  />
  <OutputPanel
    language={project.language}
    groupLabel={t(project.language, 'output.group')}
    logs={logs}
    diagnostics={allDiagnostics}
    result={result}
    onOpenDiagnostic={handleOpenDiagnostic}
  />
</ResizablePanelGroup>
```

Add exact translation values from Step 2 to the dictionaries.

Replace the desktop `.app-output` block with:

```css
.app-output {
  min-height: 0;
}
```

Keep the existing mobile rows but explicitly override the inline column template:

```css
.app-output {
  grid-template-columns: 1fr;
  grid-template-rows: minmax(300px, 1.2fr) minmax(220px, 0.8fr);
}
```

- [ ] **Step 5: Run App, storage and layout tests**

Run:

```powershell
npm test -- src/App.test.jsx src/project/projectStorage.test.js src/layout
```

Expected: all selected tests PASS; the 300ms save still writes one current version-1 project.

- [ ] **Step 6: Commit**

```powershell
git add src/App.jsx src/App.test.jsx src/i18n/i18n.js src/i18n/i18n.test.js src/App.css
git commit -m "feat: регулировать ширину предпросмотра и вывода"
```

---

### Task 6: Визуальная система, адаптивность и полная проверка

**Files:**
- Modify: `react-js-playground/src/App.css:172-350, 597-687, 738-end`
- Modify: `react-js-playground/src/App.styles.test.js:1-55`

**Interfaces:**
- Consumes: `.resizable-panel-group`, `.vertical-resize-handle`, `--panel-columns`.
- Produces: desktop-only draggable handles with hover, focus and reduced-motion states.

- [ ] **Step 1: Write failing CSS regression tests**

Replace the desktop editor-column assertion with checks that:

```js
expect(appCss).toMatch(
  /\.resizable-panel-group\s*\{[^}]*grid-template-columns:\s*var\(--panel-columns\)/,
)
expect(appCss).toMatch(
  /\.vertical-resize-handle\s*\{[^}]*cursor:\s*col-resize/,
)
expect(appCss).toMatch(
  /\.vertical-resize-handle:hover span,\s*\.vertical-resize-handle:focus-visible span\s*\{[^}]*background:\s*var\(--accent\)/,
)
expect(appCss).toMatch(
  /\.vertical-resize-handle span\s*\{[^}]*transition:[^}]*background-color/,
)
expect(mobileCss).toMatch(
  /\.vertical-resize-handle\s*\{[^}]*display:\s*none/,
)
expect(mobileCss).toMatch(
  /\.editor-grid__panels\s*\{[^}]*grid-template-columns:\s*1fr/,
)
expect(mobileCss).toMatch(
  /\.app-output\s*\{[^}]*grid-template-columns:\s*1fr/,
)
```

Keep the existing height-separator, focus and reduced-motion assertions.

- [ ] **Step 2: Run style tests and verify failure**

Run:

```powershell
npm test -- src/App.styles.test.js
```

Expected: FAIL until the final visual rules exist.

- [ ] **Step 3: Complete the CSS**

Keep the existing `.resizable-panel-group` rule and replace the minimal handle rules with:

```css
.resizable-panel-group {
  display: grid;
  grid-template-columns: var(--panel-columns);
  min-width: 0;
  min-height: 0;
}

.vertical-resize-handle {
  position: relative;
  z-index: 2;
  display: grid;
  width: 12px;
  min-width: 12px;
  place-items: center;
  cursor: col-resize;
  touch-action: none;
}

.vertical-resize-handle::before {
  position: absolute;
  inset: 0;
  content: "";
}

.vertical-resize-handle span {
  width: 3px;
  height: 44px;
  border-radius: 999px;
  background: var(--border-strong);
  transition:
    height 140ms ease,
    background-color 140ms ease,
    box-shadow 140ms ease;
}

.vertical-resize-handle:hover span,
.vertical-resize-handle:focus-visible span {
  height: 72px;
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.12);
}
```

Remove desktop `gap` rules that would double the spacing around 12px handles. Preserve panel borders and rounded corners. In `@media (max-width: 899px)`, hide `.vertical-resize-handle`, set `.editor-grid__panels` and `.app-output` to `grid-template-columns: 1fr`, and retain the existing lower vertical row sizes.

Add `.vertical-resize-handle span` to the reduced-motion transition override.

- [ ] **Step 4: Run all automated verification**

Run:

```powershell
npm test
npm run lint
npm run build
```

Expected:

- Vitest exits with all tests PASS.
- ESLint exits with code 0.
- Vite creates `dist/` and exits with code 0.

- [ ] **Step 5: Perform desktop and mobile browser verification**

Start:

```powershell
npm run dev -- --host 127.0.0.1
```

Verify at desktop width:

- two top and one bottom vertical handles are visible;
- all handles drag smoothly and stop at minimum widths;
- keyboard steps and Shift steps work;
- double-click resets the corresponding row;
- horizontal height resize remains independent;
- reloading restores saved widths;
- editor gutters, headers, preview iframe and output tabs resize without overflow.

Verify below 900px:

- vertical handles are hidden;
- editor tabs still select one editor;
- preview and output remain stacked;
- horizontal height separator keeps its 44px touch target.

- [ ] **Step 6: Commit**

```powershell
git add src/App.css src/App.styles.test.js
git commit -m "style: оформить разделители ширины панелей"
```

- [ ] **Step 7: Record final repository state**

Run:

```powershell
git status --short --branch
git log -6 --oneline
```

Expected: clean feature branch and six implementation commits after the design/plan commits.
