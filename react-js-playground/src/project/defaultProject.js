export function createDefaultProject(language) {
  const isRussian = language === 'ru'
  return {
    version: 1,
    html: isRussian
      ? '<main class="welcome">\n  <h1>РџСЂРёРІРµС‚, Playground!</h1>\n  <button id="hello">РќР°Р¶РјРё РјРµРЅСЏ</button>\n</main>'
      : '<main class="welcome">\n  <h1>Hello, Playground!</h1>\n  <button id="hello">Click me</button>\n</main>',
    css: '.welcome {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  font-family: system-ui, sans-serif;\n}\n\nbutton {\n  padding: 0.75rem 1rem;\n}',
    javascript: isRussian
      ? "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('РџСЂРёРІРµС‚!')\n})"
      : "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('Hello!')\n})",
    language,
    autoRun: true,
    activeEditor: 'html',
    splitRatio: 55,
  }
}
