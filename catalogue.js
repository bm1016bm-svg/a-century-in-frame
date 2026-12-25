'use strict';

const fold = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('臺', '台')
  .replace(/[‐‑‒–—−]/g, '-').trim();
const form = document.querySelector('#catalogue-search');
if (form) {
  const query = form.querySelector('#query');
  const summary = document.querySelector('#result-count');
  const languageLinks = document.querySelectorAll('.languages a');
  const entries = Array.from(document.querySelectorAll('[data-search]'), card => ({
    card, text: fold(card.dataset.search)
  }));

  function filterRecords() {
    const terms = fold(query.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const {card, text} of entries) {
      card.hidden = !terms.every(term => text.includes(term));
      if (!card.hidden) count++;
    }
    summary.hidden = !terms.length;
    const unit = count === 1 ? summary.dataset.singular : summary.dataset.unit;
    summary.textContent = count ? count + ' ' + unit : summary.dataset.empty;
    const value = query.value.trim();
    const current = new URL(location.href);
    if (value) current.searchParams.set('q', value);
    else current.searchParams.delete('q');
    if (current.href !== location.href) history.replaceState(history.state, '', current.href);
    for (const link of languageLinks) {
      const target = new URL(link.href);
      if (value) target.searchParams.set('q', value);
      else target.searchParams.delete('q');
      if (target.href !== link.href) link.href = target.href;
    }
  }

  function readQuery() {
    query.value = (new URLSearchParams(location.search).get('q') || '').trim();
    filterRecords();
  }

  form.hidden = false;
  form.addEventListener('submit', event => { event.preventDefault(); filterRecords(); });
  form.addEventListener('reset', () => {
    query.value = '';
    filterRecords();
    query.focus();
  });
  query.addEventListener('input', filterRecords);
  window.addEventListener('popstate', readQuery);
  readQuery();
}

const copyButton = document.querySelector('#copy-citation');
if (copyButton && navigator.clipboard?.writeText) {
  const citation = document.querySelector('#citation-text');
  const status = document.querySelector('#copy-status');
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(citation.textContent.trim());
      status.textContent = status.dataset.copied;
    } catch {
      status.textContent = status.dataset.error;
    }
  });
}
