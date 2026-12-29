(() => {
  const article = document.querySelector('.post-single');
  const options = article.querySelector('.reading-options');
  if (options) {
    const root = document.documentElement;
    for (const input of options.querySelectorAll('input')) {
      if (root.dataset[input.name] === input.value) input.checked = true;
      input.addEventListener('change', () => {
        root.dataset[input.name] = input.value;
        try { localStorage.setItem('reading-' + input.name, input.value); } catch {}
      });
    }
    document.addEventListener('click', event => {
      if (!options.contains(event.target)) options.open = false;
    });
    options.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        options.open = false;
        options.querySelector('summary').focus();
      }
    });
  }

  // Some imported posts repeat the page title as their first Markdown heading.
  const first = article.querySelector('.post-content > h1:first-child');
  if (first && first.innerText.trim() === article.querySelector('.post-title').textContent.trim()) {
    first.hidden = true;
    article.querySelector('.post-header').id = first.id;
    first.removeAttribute('id');
    const tocTitle = article.querySelector('#TableOfContents a');
    if (tocTitle) tocTitle.hidden = true;
  }

  const panel = document.getElementById('toc-sidebar');
  if (!panel) return;
  const compact = window.matchMedia('(max-width: 1080px)');
  function changeLayout() {
    if (panel.matches(':modal')) panel.close();
    // Opening a non-modal dialog with show() moves focus and scrolls the page.
    panel.open = !compact.matches;
  }
  changeLayout();
  compact.addEventListener('change', changeLayout);
  document.getElementById('toc-toggle-btn').addEventListener('click', () => panel.showModal());
  document.getElementById('toc-close-btn').addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (compact.matches && (event.target.closest('a') || event.clientX < panel.getBoundingClientRect().left)) panel.close();
  });

  const toc = panel.querySelector('nav');
  const label = document.getElementById('current-section');
  const title = label.textContent;
  const sections = Array.from(toc.querySelectorAll('a:not([hidden])'), link => ({
    link, heading: document.getElementById(decodeURIComponent(link.hash.slice(1)))
  })).filter(item => item.heading);
  let current;
  function revealCurrent() {
    if (!current || !panel.open) return;
    const offset = current.link.getBoundingClientRect().top - toc.getBoundingClientRect().top;
    if (offset < 0 || offset + current.link.offsetHeight > toc.clientHeight) {
      toc.scrollTop += offset - toc.clientHeight / 3;
    }
  }
  function updateCurrent() {
    const limit = compact.matches ? window.innerHeight / 3 : 110;
    const active = sections.findLast(item => item.heading.getBoundingClientRect().top <= limit);
    if (current === active) return;
    current?.link.removeAttribute('aria-current');
    current = active;
    current?.link.setAttribute('aria-current', 'location');
    if (current) {
      // Use the visual math only, without duplicating its hidden TeX annotation.
      const clone = current.link.cloneNode(true);
      clone.querySelectorAll('.katex-mathml').forEach(node => node.remove());
      label.textContent = clone.textContent;
    } else {
      label.textContent = title;
    }
    revealCurrent();
  }
  panel.addEventListener('toggle', revealCurrent);
  updateCurrent();
  window.addEventListener('scroll', updateCurrent, { passive: true });
  window.addEventListener('load', updateCurrent);
})();
