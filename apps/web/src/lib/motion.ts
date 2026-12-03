const selector = [
  '[data-reveal]',
  '.app-content .page-heading',
  '.app-content .stat-card',
  '.app-content .quick-card',
  '.app-content .welcome-card',
  '.app-content .record-card',
  '.app-content .table-wrap',
  '.app-content .grade-summary',
  '.app-content .enroll-form',
  '.app-content .manager-form',
  '.news-item',
  '.program-item'
].join(',');

export function revealMotion(node: HTMLElement) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  const seen = new WeakSet<Element>();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.08, rootMargin: '0px 0px 40px 0px' });

  const register = () => {
    node.querySelectorAll(selector).forEach((element, index) => {
      if (seen.has(element)) return;
      seen.add(element);
      const delay = element.getAttribute('data-delay');
      if (delay) (element as HTMLElement).style.setProperty('--reveal-delay', `${Math.min(Number(delay), 400)}ms`);
      else if (element.matches('.stat-card, .quick-card, .record-card, .news-item, .program-item')) {
        (element as HTMLElement).style.setProperty('--reveal-delay', `${(index % 4) * 65}ms`);
      }
      element.classList.add('motion-item');
      observer.observe(element);
    });
  };

  const mutations = new MutationObserver(register);
  mutations.observe(node, { childList: true, subtree: true });
  register();
  return { destroy() { mutations.disconnect(); observer.disconnect(); } };
}
