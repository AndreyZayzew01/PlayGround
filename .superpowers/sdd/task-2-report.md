# Task 2 — отчёт

## Статус

Реализованы регрессионные тесты кэширования и восстановления `formatSource`.
Production-код не изменён. Рабочее дерево было на `main`, исходный HEAD —
`ee65c62`.

## Изменённые файлы

- `react-js-playground/src/editor/formatSource.loading.test.js` — добавлены 3
  изолированных теста: blank-source short path, последовательный/конкурентный
  reuse runtime и повторная загрузка после ошибки plugin loader.
- `.superpowers/sdd/task-2-report.md` — этот отчёт.

## Команды и вывод

### RED/TDD-проверка

Команда:

```powershell
cd react-js-playground
npm test -- src/editor/formatSource.test.js src/editor/formatSource.loading.test.js
```

Вывод: `Test Files 2 passed (2)`, `Tests 10 passed (10)`.

Тест прошёл сразу, потому что commit `ee65c62` уже содержит production-реализацию
promise-кэша и удаления rejected runtime. Production-код по условию не менялся;
тесты добавлены как regression coverage. Это ограничение TDD для test-only Task 2.

### Lint

Команда:

```powershell
cd react-js-playground
npm run lint -- src/editor/formatSource.js src/editor/formatSource.test.js src/editor/formatSource.loading.test.js
```

Вывод: exit code `0`, ESLint errors отсутствуют.

### Полный suite

Команда:

```powershell
cd react-js-playground
npm test
```

Вывод: `Test Files 22 passed (22)`, `Tests 261 passed (261)`.

Дополнительно: `git diff --check` завершился с exit code `0`.

## Self-review

- Проверен короткий путь: blank source возвращается без чтения standalone/plugin.
- Проверен реальный результат вызова `formatSource`: concurrent и sequential
  вызовы возвращают форматированный результат через `loaderState.format`, а не
  только проверяют количество mock-вызовов.
- Проверена ошибка: первый вызов действительно reject-ится с loader error,
  следующий вызов действительно успешно форматирует source; `htmlReads === 2`
  подтверждает, что rejected runtime не переиспользован.
- `vi.resetModules()` изолирует внутренние module-level Maps между тестами.
- Mock-геттеры из brief технически совместимы с Vitest 4.1.10 и проходят без
  адаптации, поэтому отдельный альтернативный loading test не создавался.
- Production-файл `react-js-playground/src/editor/formatSource.js` не изменён.

## Concerns

Единственное замечание — новый тестовый файл проходит RED-проверку сразу из-за
уже существующей реализации Task 1; это зафиксировано выше. Реального дефекта
production-кода тесты не выявили, поэтому `NEEDS_CONTEXT` не требуется.
