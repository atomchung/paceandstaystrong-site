// Optional helpers: setup instructions and selectable text also work without JS.
const chinese = document.documentElement.lang === 'zh-Hant';
// Keep copied instructions on the same site, including a private local preview.
for (const guide of document.querySelectorAll('a[data-guide-url]')) {
  guide.textContent = guide.href;
}
for (const button of document.querySelectorAll('[data-copy]')) {
  const target = document.getElementById(button.dataset.copy);
  if (!target) continue;
  button.hidden = false;
  button.addEventListener('click', async () => {
    const status = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      status.textContent = chinese ? '已複製' : 'Copied';
      if (button.dataset.pacepalMode) {
        document.dispatchEvent(new CustomEvent('pacepal:message-copied', {
          detail: button.dataset.pacepalMode
        }));
      }
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(target);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = chinese ? '請複製已選取的文字' : 'Please copy the selected text';
    }
  });
}

function revealLinkedDetails(hash) {
  const target = document.getElementById(hash.slice(1));
  if (!target) return;
  for (let panel = target.closest('details'); panel; panel = panel.parentElement.closest('details')) {
    panel.open = true;
  }
}

// Open the destination before native fragment scrolling, including repeat visits to the same link.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    revealLinkedDetails(link.hash);
  }
});
window.addEventListener('hashchange', () => revealLinkedDetails(location.hash));
revealLinkedDetails(location.hash);
