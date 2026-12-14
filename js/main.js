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

  /* ---------- Titulares: dividir en palabras para la aparición con máscara ---------- */
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(document.createTextNode(part)); return; }
            const w = document.createElement("span");
            const wi = document.createElement("span");
            w.className = "w"; wi.className = "wi";
            wi.textContent = part;
            wi.style.setProperty("--i", String(i++));
            w.append(wi); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    };
    walk(el);
  }
  $$(".split").forEach(splitWords);

  /* ---------- Apariciones progresivas ---------- */
  const revealables = $$(".reveal, .reveal-image");

  // Escalonado: cada elemento recibe un pequeño retraso según su orden dentro del bloque.
  const groups = new Map();
  revealables.forEach(el => {
    const parent = el.closest("section, .motto, header, footer") || document.body;
    const n = groups.get(parent) || 0;
    groups.set(parent, n + 1);
    el.style.setProperty("--d", Math.min(n * 0.08, 0.48) + "s");
  });

  function startReveals() {
    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      revealables.forEach(el => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    revealables.forEach(el => io.observe(el));
  }

  /* ---------- Cortina de entrada (una vez por sesión) ---------- */
  const intro = $("#intro");
  let introSeen = false;
  try { introSeen = sessionStorage.getItem("meson-intro") === "1"; } catch (_) {}

  if (!intro || introSeen || reduceMotion.matches) {
    if (intro) intro.classList.add("is-done");
    startReveals();
  } else {
    try { sessionStorage.setItem("meson-intro", "1"); } catch (_) {}
    document.body.classList.add("is-locked");
    const minTime = new Promise(r => setTimeout(r, 1350));
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    const maxTime = new Promise(r => setTimeout(r, 2400));
    Promise.all([minTime, Promise.race([fonts, maxTime])]).then(() => {
      intro.classList.add("is-leaving");
      document.body.classList.remove("is-locked");
      setTimeout(startReveals, 380);
      setTimeout(() => intro.classList.add("is-done"), 1000);
    });
  }

  /* ---------- Efectos ligados al scroll (un único bucle rAF, solo transform/opacity) ---------- */
  const progress = $("#scrollProgress");
  const heroCopy = $("#heroCopy");
  const drift = $("[data-drift]");
  const parallaxEls = $$("[data-parallax]");
  const heroFrame = $(".hero-frame");
  const desktop = window.matchMedia("(min-width: 980px)");
  let ticking = false;

  function onFrame() {
    ticking = false;
    const vh = window.innerHeight;
    const y = window.scrollY;

    // Progreso de lectura
    if (progress) {
      const max = document.documentElement.scrollHeight - vh;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1).toFixed(4) : 0})`;
    }

    if (reduceMotion.matches) return;

    // Hero: el texto se aleja y se desvanece al hacer scroll (escritorio)
    if (heroCopy && hero) {
      if (desktop.matches && y < hero.offsetHeight * 1.2) {
        const p = Math.min(y / hero.offsetHeight, 1);
        heroCopy.style.transform = `translate3d(0, ${(p * 90).toFixed(1)}px, 0)`;
        heroCopy.style.opacity = String(Math.max(1 - p * 1.15, 0).toFixed(3));
      } else if (!desktop.matches) {
        heroCopy.style.transform = ""; heroCopy.style.opacity = "";
      }
    }

    // Parallax a distintas velocidades
    parallaxEls.forEach(el => {
      const min = parseInt(el.dataset.parallaxMin || "0", 10);
      if ((el === heroFrame && !desktop.matches) || window.innerWidth < min) { el.style.transform = ""; return; }
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > vh + 200) return;
      const speed = parseFloat(el.dataset.parallax) || 0.1;
      const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });

    // Título de la barra: deslizamiento horizontal
    if (drift) {
      if (window.innerWidth < 600) { drift.style.transform = ""; }
      else {
        const rect = drift.parentElement.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < vh) {
          const p = (vh - rect.top) / (vh + rect.height);
          drift.style.transform = `translate3d(${((0.5 - p) * 14).toFixed(2)}%, 0, 0)`;
        }
      }
    }
  }

  const requestFrame = () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } };
  window.addEventListener("scroll", requestFrame, { passive: true });
  window.addEventListener("resize", requestFrame);
  onFrame();

  /* ---------- Botones magnéticos (solo con ratón) ---------- */
  if (window.matchMedia("(pointer: fine)").matches && !reduceMotion.matches) {
    $$("[data-magnetic]").forEach(el => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) * 0.22;
        const y = (e.clientY - (r.top + r.height / 2)) * 0.32;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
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
