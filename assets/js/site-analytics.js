// The head loads this file only after the regional access check allows the page.
(() => {
  'use strict';

  const { measurementId, page } = document.currentScript.dataset;
  const areas = {
    '/': 'biography',
    '/portfolio/': 'research',
    '/publications/': 'publications',
    '/cv-json/': 'cv',
    '/terms/': 'privacy',
    '/404.html': 'not_found'
  };
  const area = areas[page] || (page.startsWith('/publication/') ? 'paper' : 'other');

  function referrerGroup(url) {
    if (!url) return 'direct_or_unknown';
    if (url.origin === location.origin) return 'internal';
    const host = url.hostname;
    if (/^(scholar\.|www\.)?google\.(com?\.)?[a-z]{2,3}$/.test(host)) {
      return host.startsWith('scholar.') ? 'google_scholar' : 'google';
    }
    for (const name of ['bing', 'baidu', 'github', 'linkedin', 'duckduckgo', 'researchgate']) {
      const domain = name + (name === 'researchgate' ? '.net' : '.com');
      if (host === domain || host.endsWith('.' + domain)) return name;
    }
    return 'external_other';
  }

  // Use the published path even on 404s. Keep campaign labels, not arbitrary
  // query strings, fragments, search terms or external referrer paths.
  const pageUrl = new URL(page, location.origin);
  const current = new URL(location.href);
  const params = current.searchParams;
  // This site has no search. GA4 reads these unused parameters directly
  // from the browser, even when page_location omits them.
  const searchKeys = ['q', 's', 'search', 'query', 'keyword'];
  if (searchKeys.some(key => params.has(key))) {
    searchKeys.forEach(key => params.delete(key));
    try {
      history.replaceState(history.state, '', current);
    } catch {
      return; // Don't send a spurious search if the browser disallows the change.
    }
  }
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_id']) {
    const value = params.get(key);
    if (value && /^[\p{L}\p{N} _.-]{1,80}$/u.test(value)) pageUrl.searchParams.set(key, value);
  }
  const referrer = /^https?:\/\//i.test(document.referrer) ? new URL(document.referrer) : null;
  const group = referrerGroup(referrer);
  const previousPage = group === 'internal' && areas[referrer.pathname]
    ? referrer.pathname : '/';
  const navigation = performance.getEntriesByType('navigation')[0];
  window.dataLayer = window.dataLayer || [];
  const gtag = window.gtag = function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', measurementId, {
    page_location: pageUrl.href,
    page_referrer: referrer ? referrer.origin + previousPage : '',
    content_group: area,
    site_area: area,
    arrival_type: navigation ? navigation.type : 'unknown',
    referrer_group: group
  });
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  document.head.appendChild(tag);

  // Enhanced measurement already records outbound links and file downloads
  // with their link_id. Never forward a mailto URL or its link text.
  function recordClick(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event.target.closest('a[href]');
    if (link && link.id === 'profile_email') {
      gtag('event', 'email_click', { site_area: 'profile', site_item: link.id });
    } else if (link && link.id.startsWith('nav_') && link.origin === location.origin &&
               !link.pathname.startsWith('/files/')) {
      gtag('event', 'site_navigation', { site_area: 'navigation', site_item: link.id });
    } else if (event.target.closest('#theme-toggle')) {
      gtag('event', 'site_ui', { site_area: 'navigation', site_item: 'theme_toggle' });
    }
  }
  document.addEventListener('click', recordClick, true);
  document.addEventListener('auxclick', recordClick, true);

  function observeMenu() {
    const button = document.getElementById('menu-trigger');
    if (!button) return;
    const observer = new MutationObserver(changes => {
      if (button.getAttribute('aria-expanded') === 'true' && changes.some(c => c.oldValue === 'false')) {
        gtag('event', 'site_ui', { site_area: 'navigation', site_item: 'menu_open' });
      }
    });
    observer.observe(button, { attributeOldValue: true, attributeFilter: ['aria-expanded'] });
  }

  // Only count a section once, after two uninterrupted seconds at least half
  // in view. Starting a new observation on return discards background time.
  function observeSections() {
    if (!('IntersectionObserver' in window)) return;
    const pending = new Set(document.querySelectorAll('[data-site-item]'));
    if (!pending.size) return;
    const timers = new Map();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const section = entry.target;
        clearTimeout(timers.get(section));
        timers.delete(section);
        if (document.hidden || entry.intersectionRatio < 0.5 || !pending.has(section)) continue;
        timers.set(section, setTimeout(() => {
          if (document.hidden) return;
          gtag('event', 'section_view', { site_item: section.dataset.siteItem });
          observer.unobserve(section);
          pending.delete(section);
          timers.delete(section);
        }, 2000));
      }
    }, { threshold: 0.5 });
    function refresh() {
      observer.disconnect();
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
      if (!document.hidden) pending.forEach(section => observer.observe(section));
    }
    document.addEventListener('visibilitychange', refresh);
    refresh();
  }

  // These thresholds describe how much of the scrollable distance was covered.
  // GA4's built-in scroll event measures when 90% of the document is visible.
  const steps = [25, 50, 75];
  function measureScroll() {
    const root = document.scrollingElement;
    if (document.hidden || !root || root.scrollHeight <= root.clientHeight) return;
    const percent = 100 * root.scrollTop / (root.scrollHeight - root.clientHeight);
    while (steps.length && percent >= steps[0]) {
      gtag('event', 'reading_progress', { reading_step: 'scroll_' + steps.shift() });
    }
    if (!steps.length) window.removeEventListener('scroll', measureScroll);
  }
  window.addEventListener('scroll', measureScroll, { passive: true });

  // Use one timer for the next milestone. Pause while hidden, including
  // when the browser puts this document in the back/forward cache.
  const seconds = [15, 30, 60, 120];
  let elapsed = 0;
  let started = null;
  let timer;
  function updateTime() {
    clearTimeout(timer);
    const now = performance.now();
    if (started !== null) elapsed += now - started;
    started = document.hidden ? null : now;
    while (seconds.length && elapsed >= seconds[0] * 1000) {
      gtag('event', 'visible_time', { reading_step: 'visible_' + seconds.shift() + 's' });
    }
    if (started !== null && seconds.length) {
      timer = setTimeout(updateTime, Math.ceil(seconds[0] * 1000 - elapsed));
    }
  }
  document.addEventListener('visibilitychange', updateTime);
  updateTime();

  function observePage() {
    observeMenu();
    observeSections();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', observePage, { once: true });
  } else {
    observePage();
  }
})();
