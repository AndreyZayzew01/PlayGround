import { describe, expect, it } from 'vitest'
import { formatReactFile, formatSource, languageForReactPath } from './formatSource.js'

describe('formatSource', () => {
  it.each([
    ['html', '<main><div>Hello</div></main>', '<div>Hello</div>'],
    ['css', '.card{color:red}', 'color: red;'],
    ['javascript', 'const value={answer:42}', 'const value = { answer: 42 }'],
  ])('formats %s source with its language parser', async (language, source, expected) => {
    await expect(formatSource(language, source)).resolves.toContain(expected)
  })

  it('formats JavaScript without semicolons and with single quotes', async () => {
    await expect(formatSource('javascript', 'const message = "hello";'))
      .resolves.toBe("const message = 'hello'\n")
  })

  it.each(['', '   ', '\n\t'])('returns blank source unchanged', async (source) => {
    await expect(formatSource('javascript', source)).resolves.toBe(source)
  })

  it('rejects an unsupported language with a readable error', async () => {
    await expect(formatSource('typescript', 'const value: number = 1'))
      .rejects.toThrow('Unsupported formatter language: typescript')
  })

  it('selects a formatter from a React virtual file path', async () => {
    expect(languageForReactPath('src/App.jsx')).toBe('javascript')
    expect(languageForReactPath('src/components/Counter.js')).toBe('javascript')
    expect(languageForReactPath('src/styles.css')).toBe('css')
    await expect(formatReactFile('src/App.jsx', 'const App=()=> <main/>'))
      .resolves.toContain('const App = () => <main />')
  })
})
