import { useState } from 'react'
import './App.css'
import { Editor } from './Editor.jsx'
import { ResultPanel } from './ResultPanel.jsx'

function App() {
  const [code, setCode] = useState(
    `// Пример: простые вычисления и console.log
const x = 2
const y = 3
console.log('x + y =', x + y)

// Функция, результат которой вернётся в блок \"Результат\"
function sum(a, b) {
  return a + b
}

sum(10, 20);`,
  )
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [logs, setLogs] = useState([])

  function runCode() {
    setResult(null)
    setError('')
    setLogs([])

    const capturedLogs = []
    const originalLog = console.log
    const originalError = console.error

    console.log = (...args) => {
      capturedLogs.push(args.map(String).join(' '))
      originalLog(...args)
    }
    console.error = (...args) => {
      capturedLogs.push(args.map(String).join(' '))
      originalError(...args)
    }

    try {
      // Обернём код в функцию, которая возвращает результат последнего выражения
      const codeLines = code.trim().split('\n')
      const lastLine = codeLines[codeLines.length - 1]?.trim()
      
      // Если последняя строка - это выражение (вызов функции, переменная и т.д.), 
      // добавляем return, игнорируя наличие return внутри функций
      let codeToExecute = code
      if (lastLine && 
          !lastLine.startsWith('const ') && 
          !lastLine.startsWith('let ') && 
          !lastLine.startsWith('var ') && 
          !lastLine.startsWith('function ') && 
          !lastLine.startsWith('class ') &&
          !lastLine.startsWith('//') &&
          lastLine.length > 0 &&
          !lastLine.match(/^\s*$/)) {  // не пустая строка или только пробелы
        // Убираем точку с запятой в конце последней строки, если есть
        const lastLineWithoutSemicolon = lastLine.endsWith(';') 
          ? lastLine.slice(0, -1).trim() 
          : lastLine
        codeLines[codeLines.length - 1] = `return ${lastLineWithoutSemicolon}`
        codeToExecute = codeLines.join('\n')
      }
      
      // Выполняем код как функцию
      const fn = new Function(codeToExecute)
      const value = fn()
      
      // Если результат undefined, выводим его в консоль, иначе устанавливаем как результат
      if (typeof value === 'undefined') {
        capturedLogs.push('undefined')
        setResult(null)
      } else {
        setResult(value)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      console.log = originalLog
      console.error = originalError
      setLogs(capturedLogs)
    }
  }

  // Можно сразу показать результат примера при первой загрузке
  // runCode() вызывать напрямую нельзя (сломает React), поэтому запускаем по кнопке

  return (
    <div className="app-root">
      <header className="app-header">
        <h1 className="app-title">JS Playground</h1>
        <p className="app-subtitle">
          Слева пишите JavaScript-код, справа — результат и логи.
        </p>
      </header>

      <main className="app-main">
        <Editor code={code} onChange={setCode} onRun={runCode} />
        <ResultPanel result={result} error={error} logs={logs} />
      </main>
    </div>
  )
}

export default App
