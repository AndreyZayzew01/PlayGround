const reactCompletions = Object.freeze([
  { label: 'useState', type: 'function', detail: 'React Hook' },
  { label: 'useEffect', type: 'function', detail: 'React Hook' },
  { label: 'StrictMode', type: 'class', detail: 'React component' },
  { label: 'createRoot', type: 'function', detail: 'react-dom/client' },
])

export const reactCompletionSource = (context) => ({
  from: context.matchBefore(/\w*/)?.from ?? context.pos,
  options: reactCompletions,
})
