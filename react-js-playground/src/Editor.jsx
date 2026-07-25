import { useState } from 'react'
import PropTypes from 'prop-types'

export function Editor({ code, onChange, onRun }) {
  const [fontSize, setFontSize] = useState('0.9rem')

  const lines = code.split('\n')

  const handleClear = () => {
    onChange('')
  }

  const handleFormat = () => {
    try {
      // Используем простую функцию форматирования
      const formatted = formatCode(code)
      onChange(formatted)
    } catch (e) {
      console.warn('Не удалось отформатировать код:', e)
    }
  }

  // Функция форматирования кода с отступами
  const formatCode = (code) => {
    if (!code || !code.trim()) return code
    
    const lines = code.split('\n')
    const formatted = []
    let indent = 0
    const indentSize = 2
    
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i]
      const trimmed = line.trim()
      
      // Пропускаем пустые строки
      if (!trimmed) {
        formatted.push('')
        continue
      }
      
      // Уменьшаем отступ перед закрывающими скобками
      if (trimmed === '}' || trimmed === ']' || trimmed === ')') {
        indent = Math.max(0, indent - indentSize)
      }
      
      // Нормализуем пробелы в строке (но не переносы строк!)
      let normalizedLine = trimmed
        // Убираем множественные пробелы (но не переносы строк)
        .replace(/[ \t]+/g, ' ')
        // Убираем пробелы перед точками с запятой и запятыми
        .replace(/\s*([;,])/g, '$1')
        // Добавляем пробелы после точек с запятой и запятых (если не в конце строки)
        .replace(/([;,])(?!\s|$)/g, '$1 ')
        // Добавляем пробелы после ключевых слов перед скобками
        .replace(/\b(if|else|for|while|function|const|let|var|return)\s*\(/g, '$1 (')
        .replace(/\b(if|else|for|while|function|const|let|var|return)\s*\{/g, '$1 {')
      
      // Добавляем отступ к строке
      const indentedLine = ' '.repeat(indent) + normalizedLine
      formatted.push(indentedLine)
      
      // Увеличиваем отступ после открывающих скобок
      if (normalizedLine.endsWith('{') || normalizedLine.endsWith('[')) {
        indent += indentSize
      }
      // Увеличиваем отступ после ключевых слов с открывающей скобкой
      else if (
        normalizedLine.match(/\b(if|else|for|while|function|class|try|catch|finally)\s*\(/) ||
        normalizedLine.match(/\b(if|else|for|while|function|class|try|catch|finally)\s*\{/)
      ) {
        indent += indentSize
      }
    }
    
    return formatted.join('\n')
  }

  const handleBlur = () => {
    // Автоматическое форматирование при потере фокуса
    handleFormat()
  }

  return (
    <section className="panel panel-left">
      <div className="editor-header">
        <h2 className="panel-title">Код</h2>
        <div className="editor-toolbar">
          <button
            type="button"
            className="toolbar-button"
            onClick={handleFormat}
          >
            Форматировать
          </button>
          <button
            type="button"
            className="toolbar-button"
            onClick={handleClear}
          >
            Очистить
          </button>
          <select
            className="toolbar-select"
            value={fontSize}
            onChange={(e) => setFontSize(e.target.value)}
          >
            <option value="0.8rem">Мелкий</option>
            <option value="0.9rem">Средний</option>
            <option value="1rem">Крупный</option>
          </select>
        </div>
      </div>

      <div className="editor-shell">
        <div className="editor-line-numbers">
          {lines.map((_, index) => (
            <div key={index} className="editor-line-number">
              {index + 1}
            </div>
          ))}
        </div>
        <textarea
          className="code-editor"
          style={{ fontSize }}
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onBlur={handleBlur}
          spellCheck={false}
          placeholder="// Напишите здесь ваш JavaScript-код"
        />
      </div>

      <button className="run-button" type="button" onClick={onRun}>
        Выполнить
      </button>
    </section>
  )
}

Editor.propTypes = {
  code: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  onRun: PropTypes.func.isRequired,
}

