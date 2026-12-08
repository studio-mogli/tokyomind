(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const root = document.documentElement;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Footer year
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  // Reading progress (transform only, throttled to one update per frame)
  const progress = $(".progress span");
  let progressQueued = false;
  const updateProgress = () => {
    progressQueued = false;
    const scrollable = root.scrollHeight - window.innerHeight;
    const amount = scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0;
    if (progress) progress.style.transform = `scaleX(${amount})`;
  };
  window.addEventListener("scroll", () => {
    if (!progressQueued) { progressQueued = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });
  window.addEventListener("resize", updateProgress, { passive: true });
  updateProgress();

  // Ticker: repeat the content until one group is wider than the screen,
  // so the loop never shows an empty gap on wide monitors.
  const groups = $$(".ticker-group");
  if (groups.length === 2) {
    const [first, second] = groups;
    const base = [...first.children].map(node => node.cloneNode(true));
    const fill = () => {
      first.replaceChildren(...base.map(node => node.cloneNode(true)));
      let guard = 0;
      while (first.scrollWidth < window.innerWidth && guard++ < 12) {
        base.forEach(node => first.appendChild(node.cloneNode(true)));
      }
      second.replaceChildren(...[...first.children].map(node => node.cloneNode(true)));
    };
    fill();
    let tickerTimer;
    window.addEventListener("resize", () => {
      clearTimeout(tickerTimer);
      tickerTimer = setTimeout(fill, 200);
    }, { passive: true });
  }

  // Scroll reveal, with a safe fallback for older browsers
  const revealItems = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -35px 0px" });
    revealItems.forEach(item => observer.observe(item));
  } else {
    revealItems.forEach(item => item.classList.add("is-visible"));
  }

  // Mobile navigation
  const toggle = $(".menu-toggle");
  const menu = $(".mobile-menu");
  const setMenu = open => {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.classList.toggle("open", open);
    menu.setAttribute("aria-hidden", String(!open));
    document.body.classList.toggle("menu-open", open);
  };
  if (toggle && menu) {
    toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
    $$("a", menu).forEach(link => link.addEventListener("click", () => setMenu(false)));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    });
    // Never leave the menu open if the window grows to desktop size
    window.matchMedia("(min-width: 801px)").addEventListener("change", event => {
      if (event.matches) setMenu(false);
    });
  }

  // ---------------------------------------------------------------
  // Pointer effects: one animation loop drives the cursor, the magnetic
  // buttons and the hero light. Everything uses transform/translate only
  // (no left/top), eases with a frame-rate independent lerp, and the loop
  // sleeps whenever nothing is moving.
  // ---------------------------------------------------------------
  if (!finePointer) return;

  const dot = $(".cursor-dot");
  const ring = $(".cursor-ring");
  const hero = $(".hero");
  const orbOne = hero && $(".orb-one", hero);
  const orbTwo = hero && $(".orb-two", hero);

  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const ringPos = { x: mouse.x, y: mouse.y, scale: 1, targetScale: 1 };
  const orbs = { x: 0, y: 0, tx: 0, ty: 0 };
  const magnets = [];
  let running = false;
  let last = 0;
  let seenMouse = false;

  const ease = (current, target, factor, dt) =>
    current + (target - current) * (1 - Math.pow(1 - factor, dt / 16.667));

  const frame = now => {
    const dt = Math.min(now - last || 16.667, 50);
    last = now;
    let moving = false;

    if (dot && ring) {
      dot.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0) translate(-50%, -50%)`;
      ringPos.x = ease(ringPos.x, mouse.x, 0.22, dt);
      ringPos.y = ease(ringPos.y, mouse.y, 0.22, dt);
      ringPos.scale = ease(ringPos.scale, ringPos.targetScale, 0.2, dt);
      ring.style.transform =
        `translate3d(${ringPos.x}px, ${ringPos.y}px, 0) translate(-50%, -50%) scale(${ringPos.scale})`;
      if (Math.abs(mouse.x - ringPos.x) > 0.1 || Math.abs(mouse.y - ringPos.y) > 0.1 ||
          Math.abs(ringPos.targetScale - ringPos.scale) > 0.002) moving = true;
    }

    for (const m of magnets) {
      m.x = ease(m.x, m.tx, 0.18, dt);
      m.y = ease(m.y, m.ty, 0.18, dt);
      m.el.style.setProperty("--mx", `${m.x.toFixed(2)}px`);
      m.el.style.setProperty("--my", `${m.y.toFixed(2)}px`);
      if (Math.abs(m.x - m.tx) > 0.05 || Math.abs(m.y - m.ty) > 0.05) moving = true;
    }

    if (orbOne && orbTwo) {
      orbs.x = ease(orbs.x, orbs.tx, 0.06, dt);
      orbs.y = ease(orbs.y, orbs.ty, 0.06, dt);
      orbOne.style.translate = `${(orbs.x * 22).toFixed(2)}px ${(orbs.y * 18).toFixed(2)}px`;
      orbTwo.style.translate = `${(orbs.x * -15).toFixed(2)}px ${(orbs.y * -12).toFixed(2)}px`;
      if (Math.abs(orbs.x - orbs.tx) > 0.001 || Math.abs(orbs.y - orbs.ty) > 0.001) moving = true;
    }

    if (moving) requestAnimationFrame(frame);
    else running = false;
  };
  const wake = () => {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  if (dot && ring) {
    root.classList.add("has-cursor");

    window.addEventListener("pointermove", event => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      if (!seenMouse) {
        // Start the ring exactly under the pointer so it never swoops in from the middle
        seenMouse = true;
        ringPos.x = mouse.x;
        ringPos.y = mouse.y;
        root.classList.add("cursor-on");
      }
      wake();
    }, { passive: true });

    // Hide when the pointer leaves the window, show again on return
    document.addEventListener("pointerleave", () => root.classList.remove("cursor-on"));
    document.addEventListener("pointerenter", () => { if (seenMouse) root.classList.add("cursor-on"); });

    // Hover state for any link or button, including ones added later (event delegation)
    const setHover = on => {
      ring.classList.toggle("hover", on);
      ringPos.targetScale = on ? 1.9 : 1;
      wake();
    };
    document.addEventListener("pointerover", event => {
      if (event.target.closest && event.target.closest("a, button")) setHover(true);
    });
    document.addEventListener("pointerout", event => {
      const from = event.target.closest && event.target.closest("a, button");
      const to = event.relatedTarget && event.relatedTarget.closest && event.relatedTarget.closest("a, button");
      if (from && !to) setHover(false);
    });
  }

  // Gentle magnetic pull
  if (!reduceMotion) {
    $$(".magnetic").forEach(el => {
      const m = { el, x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, ready: false };
      magnets.push(m);
      const measure = () => {
        // Resting centre = measured centre minus the offset we have applied ourselves
        const rect = el.getBoundingClientRect();
        m.cx = rect.left + rect.width / 2 - m.x;
        m.cy = rect.top + rect.height / 2 - m.y;
        m.ready = true;
      };
      el.addEventListener("pointerenter", measure);
      el.addEventListener("pointermove", event => {
        if (!m.ready) measure();
        m.tx = (event.clientX - m.cx) * 0.14;
        m.ty = (event.clientY - m.cy) * 0.14;
        wake();
      });
      el.addEventListener("pointerleave", () => { m.tx = 0; m.ty = 0; m.ready = false; wake(); });
    });

    // Pointer-reactive hero light, eased instead of snapping
    if (hero && orbOne && orbTwo) {
      hero.addEventListener("pointermove", event => {
        const rect = hero.getBoundingClientRect();
        orbs.tx = (event.clientX - rect.left) / rect.width - 0.5;
        orbs.ty = (event.clientY - rect.top) / rect.height - 0.5;
        wake();
      }, { passive: true });
      hero.addEventListener("pointerleave", () => { orbs.tx = 0; orbs.ty = 0; wake(); });
    }
  }
})();
