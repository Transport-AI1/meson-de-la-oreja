/* El Mesón de la Oreja — interfaz: navegación, menú móvil, apariciones, parallax y mapa. */
(() => {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Navegación: estado al hacer scroll ---------- */
  const nav = $("#nav");
  const hero = $("#inicio");
  const launcher = $(".voice-launcher");

  const onScrollState = () => {
    const y = window.scrollY;
    nav.classList.toggle("is-scrolled", y > 8);
    if (launcher && hero) {
      launcher.classList.toggle("is-visible", y > hero.offsetHeight * 0.7);
    }
  };
  onScrollState();
  window.addEventListener("scroll", onScrollState, { passive: true });

  /* ---------- Menú móvil ---------- */
  const toggle = $("#menuToggle");
  const menu = $("#mobileMenu");
  let closeTimer = null;

  const menuFocusables = () => $$("a, button", menu).concat(toggle);

  function openMenu() {
    clearTimeout(closeTimer);
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("open"));
    document.body.classList.add("menu-open", "is-locked");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Cerrar menú");
    const first = $("a", menu);
    if (first) first.focus({ preventScroll: true });
  }

  function closeMenu(returnFocus = true) {
    menu.classList.remove("open");
    document.body.classList.remove("menu-open", "is-locked");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Abrir menú");
    closeTimer = setTimeout(() => { menu.hidden = true; }, 400);
    if (returnFocus) toggle.focus({ preventScroll: true });
  }

  toggle.addEventListener("click", () => {
    toggle.getAttribute("aria-expanded") === "true" ? closeMenu() : openMenu();
  });
  $$("a", menu).forEach(a => a.addEventListener("click", () => closeMenu(false)));

  document.addEventListener("keydown", (e) => {
    if (toggle.getAttribute("aria-expanded") !== "true") return;
    if (e.key === "Escape") { closeMenu(); return; }
    if (e.key === "Tab") {
      const items = menuFocusables();
      const i = items.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });

  window.matchMedia("(min-width: 900px)").addEventListener("change", (mq) => {
    if (mq.matches && toggle.getAttribute("aria-expanded") === "true") closeMenu(false);
  });

  /* ---------- Enlace activo en la navegación ---------- */
  const navLinks = $$(".nav-links a");
  const sections = navLinks.map(a => $(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window && sections.length) {
    window.addEventListener("scroll", () => {
      if (window.scrollY < (hero ? hero.offsetHeight * 0.6 : 300)) navLinks.forEach(a => a.setAttribute("aria-current", "false"));
    }, { passive: true });
    const spy = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        navLinks.forEach(a => a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + entry.target.id)));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach(s => spy.observe(s));
  }

  /* ---------- Apariciones progresivas ---------- */
  const revealables = $$(".reveal, .reveal-image");

  // Escalonado: cada elemento recibe un pequeño retraso según su orden dentro del bloque.
  const groups = new Map();
  revealables.forEach(el => {
    const parent = el.closest("section, .motto, header") || document.body;
    const n = groups.get(parent) || 0;
    groups.set(parent, n + 1);
    el.style.setProperty("--d", Math.min(n * 0.08, 0.48) + "s");
  });

  if (reduceMotion.matches || !("IntersectionObserver" in window)) {
    revealables.forEach(el => el.classList.add("is-in"));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    revealables.forEach(el => io.observe(el));
  }

  /* ---------- Parallax sutil (rAF, solo transform) ---------- */
  const parallaxEls = $$("[data-parallax]");
  const heroFrame = $(".hero-frame");
  const desktop = window.matchMedia("(min-width: 980px)");
  let ticking = false;

  function updateParallax() {
    ticking = false;
    const vh = window.innerHeight;
    parallaxEls.forEach(el => {
      if (el === heroFrame && !desktop.matches) { el.style.transform = ""; return; }
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -100 || rect.top > vh + 100) return;
      const speed = parseFloat(el.dataset.parallax) || 0.1;
      const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
  }

  if (!reduceMotion.matches && parallaxEls.length) {
    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(updateParallax); } };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    updateParallax();
  }

  /* ---------- Mapa bajo demanda (sin cargar Google hasta que se pide) ---------- */
  const loadMap = $("#loadMap");
  const mapCard = $("#mapCard");
  if (loadMap && mapCard) {
    loadMap.addEventListener("click", () => {
      const iframe = document.createElement("iframe");
      iframe.title = "Mapa: El Mesón de la Oreja, Calle de Longares 32, Madrid";
      iframe.loading = "lazy";
      iframe.referrerPolicy = "no-referrer-when-downgrade";
      iframe.src = "https://www.google.com/maps?q=" + encodeURIComponent("El Mesón de la Oreja, Calle de Longares 32, Madrid") + "&output=embed";
      mapCard.replaceChildren(iframe);
      iframe.focus();
    });
  }
})();
