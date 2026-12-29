// Run after the two locally hosted KaTeX scripts. Goldmark has already
// identified each math node, so dollar signs in prose and code are left alone.
(() => {
  if (!window.renderMathInElement) return;

  // Permit a line break between items of a long list, keeping arguments,
  // subscripts, escaped punctuation and text inside braces intact.
  function wrapList(tex) {
    if (tex.length < 40 || !tex.includes(',')) return tex;
    let depth = 0;
    return tex.replace(/\\.|[{}]|,(?=\s|\\quad\b|\\;)/g, token => {
      if (token === '{') depth++;
      if (token === '}') depth--;
      return !depth && token === ',' ? ',\\allowbreak ' : token;
    });
  }

  // Older posts contain multiline equations without an explicit environment.
  function wrapDisplay(tex) {
    if (!tex.includes('\\\\') || /\\begin\{/.test(tex)) return tex;
    const env = tex.includes('&') ? 'aligned' : 'gathered';
    return '\\begin{' + env + '}\n' + tex + '\n\\end{' + env + '}';
  }

  for (const node of document.querySelectorAll('.math, #TableOfContents')) {
    renderMathInElement(node, {
      delimiters: [
        {left: '$$', right: '$$', display: true},
        {left: '$', right: '$', display: false},
        {left: '\\(', right: '\\)', display: false},
        {left: '\\[', right: '\\]', display: true}
      ],
      preProcess: node.classList.contains('math-display') ? wrapDisplay : wrapList,
      throwOnError: false,
      strict: 'ignore'
    });
  }

  // Only genuinely unbreakable fragments need a horizontal scrollbar.
  // Leave KaTeX's baseline alone for normal inline math.
  const observer = new ResizeObserver(entries => {
    for (const {target} of entries) {
      target.classList.toggle('wide', target.scrollWidth > target.clientWidth + 2);
    }
  });
  for (const part of document.querySelectorAll('.math-inline .katex-html > .base')) {
    observer.observe(part);
  }
})();
