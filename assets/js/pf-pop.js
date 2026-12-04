/* pf-pop.js — cute pop-out characters, selectively placed.
   Hover/focus only (never permanent). Targeted at prominent content boxes:
   project cards, blog cards, testimonials, support/info/education cards,
   skill boxes. Skips: case-study sidebar cards, admin cards, feedback
   cards (they have their own characters), form cards, footer/nav, and
   anything already popping. Hard cap of 10 per page. */
(() => {
  const POOL = ['wave', 'point', 'coffee', 'think', 'code', 'book', 'celebrate', 'thumb', 'star', 'lightbulb', 'write', 'phone', 'rocket'];
  const BASE = new URL('../images/chibi-set/', document.currentScript ? document.currentScript.src : location.href).href;
  const MAX_PER_PAGE = 10;

  const isCandidate = el => {
    for (const c of el.classList) {
      if (c.startsWith('cs-') || c.startsWith('adm-') || c.startsWith('feedback')) return false;
      if (c === 'card' || c === 'cards' || c.endsWith('-card') ||
          c === 'panel' || c.endsWith('-panel') ||
          c === 'tile' || c.endsWith('-tile') ||
          c === 'skill-bar' || c === 'skill-category') return true;
    }
    return false;
  };

  const eligible = el => {
    if (el.dataset.pfPop) return false;
    if (el.closest('footer, nav, header, form, dialog, .pop-anchor, .feedback-section')) return false;
    if (el.querySelector('input, textarea, select, .pop-out, .pf-pop, .pop-char')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.position === 'fixed') return false;
    const r = el.getBoundingClientRect();
    if (r.width < 230 || r.height < 150) return false; /* skip small chips/boxes */
    return true;
  };

  let n = 0, placed = 0;
  const SEL = '[class*="card"], [class*="panel"], [class*="tile"], .skill-bar, .skill-category';
  const scan = () => {
    document.querySelectorAll(SEL).forEach(el => {
      if (placed >= MAX_PER_PAGE) return;
      if (!isCandidate(el) || !eligible(el)) return;
      el.dataset.pfPop = '1';
      el.classList.add('pf-pop-host');
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      const img = document.createElement('img');
      img.className = 'pf-pop';
      if (getComputedStyle(el).overflow !== 'visible') img.classList.add('pf-pop-in');
      img.src = `${BASE}chibi-${POOL[n % POOL.length]}.webp`;
      n++; placed++;
      img.alt = '';
      img.loading = 'lazy';
      img.setAttribute('aria-hidden', 'true');
      el.appendChild(img);
    });
  };

  const run = () => { scan(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  window.addEventListener('load', () => setTimeout(scan, 350));

  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 260); })
    .observe(document.body, { childList: true, subtree: true });
})();