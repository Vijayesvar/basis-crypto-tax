/**
 * Scroll reveal that doesn't wait for React. The CSS only hides .reveal elements under html.js,
 * so without JS, or before this runs, everything is visible. Safe to run more than once.
 */
export function revealInit() {
  document.documentElement.classList.add("js");
  const show = (e: Element) => e.classList.add("is-in");
  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll(".reveal").forEach(show);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => entries.forEach((en) => {
      if (en.isIntersecting) { show(en.target); io.unobserve(en.target); }
    }),
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  const scan = () => document.querySelectorAll(".reveal:not(.is-in)").forEach((e) => io.observe(e));
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  // Safety net for browsers that throttle the observer: reveal anything scrolled past or on screen.
  const sweep = () => document.querySelectorAll(".reveal:not(.is-in)").forEach((e) => { if (e.getBoundingClientRect().top < window.innerHeight) show(e); });
  window.addEventListener("scroll", sweep, { passive: true });
  setTimeout(sweep, 1200);
}

