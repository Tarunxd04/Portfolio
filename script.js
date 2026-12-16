/* =========================================================
   TARUN.DEV — INTERACTIVE 3D DEVELOPER AVATAR & PORTFOLIO ENGINE
========================================================= */

let lenisInstance = null;
const cleanupCallbacks = [];
const PRELOADER_SEEN_KEY = 'tarun_portfolio_preloader_seen';

const reducedMotionQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

function safeInit(name, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[Tarun.dev] Error initializing ${name}:`, err);
  }
}

function createVisibilityAnimationController(element, stepAndRender, renderSingleFrame, onDispose) {
  let rafId = null;
  let isInViewport = false;
  let isDisposed = false;

  const canAnimate = () =>
    !isDisposed && isInViewport && !document.hidden && !prefersReducedMotion();

  const tick = () => {
    rafId = null;
    if (!canAnimate()) return;
    stepAndRender();
    rafId = requestAnimationFrame(tick);
  };

  const start = () => {
    if (rafId !== null || !canAnimate()) return;
    rafId = requestAnimationFrame(tick);
  };

  const stop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const sync = () => {
    if (canAnimate()) start();
    else stop();
  };

  let observer = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.target === element) {
            isInViewport = entry.isIntersecting;
            if (isInViewport && prefersReducedMotion()) renderSingleFrame();
            sync();
          }
        });
      },
      { rootMargin: '80px 0px', threshold: 0.01 }
    );
    observer.observe(element);
  } else {
    isInViewport = true;
    sync();
  }

  const onVisibilityChange = () => sync();
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onMotionPrefChange = () => {
    if (prefersReducedMotion()) {
      stop();
      renderSingleFrame();
    } else {
      sync();
    }
  };
  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', onMotionPrefChange);
  }

  renderSingleFrame();

  const destroy = () => {
    if (isDisposed) return;
    isDisposed = true;
    stop();
    if (observer) observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (reducedMotionQuery && reducedMotionQuery.removeEventListener) {
      reducedMotionQuery.removeEventListener('change', onMotionPrefChange);
    }
    if (typeof onDispose === 'function') onDispose();
  };

  cleanupCallbacks.push(destroy);
  return { start, stop, destroy };
}

window.addEventListener('pagehide', () => {
  cleanupCallbacks.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
});

function bootstrapPortfolio() {
  safeInit('Preloader', initPreloader);
  safeInit('NavbarScroll', initNavbarScroll);
  safeInit('Hero3DAvatarInteractive', initHero3DAvatarInteractive);
  safeInit('SearchModal', initSearchModal);
  safeInit('ProjectFilters', initProjectFilters);
  safeInit('CustomCursor', initCustomCursor);
  safeInit('SmoothScrollAndAnimations', initSmoothScrollAndAnimations);
  safeInit('MobileMenu', initMobileMenu);
  safeInit('BackToTop', initBackToTop);
  safeInit('TechStack3DSpheres', initTechStack3DSpheres);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapPortfolio);
} else {
  bootstrapPortfolio();
}

/* ---------------------------------------------------------
   1. SESSION-AWARE PRELOADER
--------------------------------------------------------- */
function initPreloader() {
  const preloader = document.getElementById('preloader');
  const preloaderText = document.getElementById('preloader-text');
  const avatarStage = document.getElementById('hero-avatar-stage');

  let alreadySeen = false;
  try {
    alreadySeen =
      document.documentElement.classList.contains('preloader-skip') ||
      sessionStorage.getItem(PRELOADER_SEEN_KEY) === '1';
  } catch (_) {
    alreadySeen = false;
  }

  const revealHeroImmediately = () => {
    if (preloader) preloader.classList.add('preloader-done');
    if (avatarStage) avatarStage.classList.add('is-visible');
    if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.refresh();
  };

  if (!preloader || !preloaderText || alreadySeen || prefersReducedMotion()) {
    revealHeroImmediately();
    return;
  }

  try { sessionStorage.setItem(PRELOADER_SEEN_KEY, '1'); } catch (_) {}

  const durationMs = 600;
  const startTime = performance.now();

  function stepCounter(now) {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    const pct = Math.round(eased * 100);
    preloaderText.textContent = `LOADING ${pct}%`;

    if (t < 1) {
      requestAnimationFrame(stepCounter);
      return;
    }

    preloaderText.textContent = 'READY';
    setTimeout(() => {
      preloader.classList.add('preloader-done');
      setTimeout(() => {
        if (avatarStage) avatarStage.classList.add('is-visible');
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.refresh();
      }, 150);
    }, 100);
  }

  requestAnimationFrame(stepCounter);
}

/* ---------------------------------------------------------
   2. HERO INTERACTIVE 3D AVATAR STAGE + THREE.JS ORBIT SCENE
   True multi-layer Z-depth parallax + WebGL orbital rings
   positioned behind shoulders/torso (never crossing face)
--------------------------------------------------------- */
function initHero3DAvatarInteractive() {
  const stage = document.getElementById('hero-avatar-stage');
  const rig = document.getElementById('avatar-3d-rig');
  const canvasHost = document.getElementById('hero-3d-orbit-canvas');

  if (!stage || !rig) return;

  let targetRotY = 0;
  let targetRotX = 0;
  let currentRotY = 0;
  let currentRotX = 0;

  let dragBaseY = 0;
  let dragBaseX = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let pulseBoost = 0;

  stage.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    stage.classList.add('is-dragging');
    stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
  });

const heroSection = document.getElementById('hero');

  // Keep click-and-drag active on window only while dragging
  window.addEventListener('pointermove', (e) => {
    if (prefersReducedMotion() || !isDragging) return;

    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    targetRotY = Math.max(-22, Math.min(22, dragBaseY + dx * 0.13));
    targetRotX = Math.max(-14, Math.min(14, dragBaseX - dy * 0.09));
  });

  // Lock cursor-based 3D orbit strictly to the #hero section
  if (heroSection) {
    heroSection.addEventListener('pointermove', (e) => {
      if (prefersReducedMotion() || isDragging) return;

      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (window.innerWidth * 0.45)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (window.innerHeight * 0.45)));

      targetRotY = dragBaseY + nx * 9;
      targetRotX = dragBaseX - ny * 6;
    });

    // Settle back to resting angle as soon as the cursor leaves #hero
    heroSection.addEventListener('pointerleave', () => {
      if (isDragging) return;
      targetRotY = dragBaseY;
      targetRotX = dragBaseX;
    });
  }

  const endDrag = () => {
    if (!isDragging) return;
    isDragging = false;
    dragBaseY = Math.max(-12, Math.min(12, targetRotY * 0.45));
    dragBaseX = Math.max(-8, Math.min(8, targetRotX * 0.45));
    stage.classList.remove('is-dragging');
  };

  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  let renderer = null;
  let scene = null;
  let camera = null;
  let orbitGroup = null;
  let particleMesh = null;
  let ring1 = null;
  let ring2 = null;
  const disposable = [];

  if (canvasHost && typeof THREE !== 'undefined') {
    const w = canvasHost.clientWidth || 620;
    const h = canvasHost.clientHeight || 640;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.z = 9.5;

    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    canvasHost.appendChild(renderer.domElement);

    orbitGroup = new THREE.Group();
    orbitGroup.position.set(0.08, -0.55, 0);
    scene.add(orbitGroup);

    // Sweeping Golden Orbital Energy Rings behind shoulders & torso
    const ringGeo1 = new THREE.TorusGeometry(3.15, 0.015, 12, 140);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0xff9f43,
      transparent: true,
      opacity: 0.45,
    });
    ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(1.22, 0.32, -0.22);
    orbitGroup.add(ring1);
    disposable.push(ringGeo1, ringMat1);

    const ringGeo2 = new THREE.TorusGeometry(3.65, 0.01, 12, 140);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0xff7a1a,
      transparent: true,
      opacity: 0.28,
    });
    ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(1.36, -0.38, 0.26);
    orbitGroup.add(ring2);
    disposable.push(ringGeo2, ringMat2);

    // Floating Amber Neural Sparkle Particles
    const count = 95;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = 2.5 + Math.random() * 2.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.85;
      positions[i * 3] = radius * Math.cos(theta) * Math.cos(phi);
      positions[i * 3 + 1] = radius * Math.sin(phi) * 1.05;
      positions[i * 3 + 2] = radius * Math.sin(theta) * Math.cos(phi) * 0.55;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pMat = new THREE.PointsMaterial({
      color: 0xffc680,
      size: 0.08,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    particleMesh = new THREE.Points(pGeo, pMat);
    orbitGroup.add(particleMesh);
    disposable.push(pGeo, pMat);

    const onResize = () => {
      if (!canvasHost || !renderer || !camera) return;
      const nw = canvasHost.clientWidth || 620;
      const nh = canvasHost.clientHeight || 640;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);
    cleanupCallbacks.push(() => window.removeEventListener('resize', onResize));
  }

  let clockTime = 0;

  const renderSingleFrame = () => {
    rig.style.transform = `rotateX(${currentRotX.toFixed(2)}deg) rotateY(${currentRotY.toFixed(2)}deg)`;
    if (renderer && scene && camera) renderer.render(scene, camera);
  };

  const stepAndRender = () => {
    clockTime += 0.012;
    pulseBoost *= 0.94;

    currentRotY += (targetRotY - currentRotY) * 0.09;
    currentRotX += (targetRotX - currentRotX) * 0.09;

    rig.style.transform = `rotateX(${currentRotX.toFixed(2)}deg) rotateY(${currentRotY.toFixed(2)}deg)`;

    if (orbitGroup && renderer && scene && camera) {
      const speedMult = 1 + pulseBoost * 3.5;
      if (ring1) ring1.rotation.z += 0.0035 * speedMult;
      if (ring2) ring2.rotation.z -= 0.0025 * speedMult;
      if (particleMesh) {
        particleMesh.rotation.y += 0.0028 * speedMult;
        particleMesh.rotation.x = Math.sin(clockTime * 0.6) * 0.08;
      }
      orbitGroup.rotation.y = (currentRotY * Math.PI) / 180 * 1.15;
      orbitGroup.rotation.x = (currentRotX * Math.PI) / 180 * 0.9;
      renderer.render(scene, camera);
    }
  };

  createVisibilityAnimationController(stage, stepAndRender, renderSingleFrame, () => {
    disposable.forEach((d) => d.dispose && d.dispose());
    if (renderer) renderer.dispose();
  });
}

/* ---------------------------------------------------------
   3. NAVBAR SCROLL STATE
--------------------------------------------------------- */
function initNavbarScroll() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;

  const updateNav = () => {
    if (window.scrollY > 20) navbar.classList.add('is-scrolled');
    else navbar.classList.remove('is-scrolled');
  };

  updateNav();
  window.addEventListener('scroll', updateNav, { passive: true });
}

/* ---------------------------------------------------------
   5. SEARCH MODAL OVERLAY
--------------------------------------------------------- */
function initSearchModal() {
  const triggerBtn = document.getElementById('search-trigger-btn');
  const modal = document.getElementById('search-modal');
  const closeBtn = document.getElementById('search-close-btn');
  const input = document.getElementById('portfolio-search-input');
  const chips = document.querySelectorAll('.search-cat-chip');
  const items = document.querySelectorAll('[data-search-item]');
  const countEl = document.getElementById('search-results-count');
  const emptyEl = document.getElementById('search-empty-state');

  if (!triggerBtn || !modal || !input) return;

  let activeCat = 'all';

  const filterSearch = () => {
    const query = input.value.trim().toLowerCase();
    let visibleCount = 0;

    items.forEach((item) => {
      const cats = (item.dataset.cat || '').split(/\s+/);
      const haystack = `${item.textContent || ''} ${item.dataset.keywords || ''}`.toLowerCase();
      const catMatch = activeCat === 'all' || cats.includes(activeCat);
      const queryMatch = !query || haystack.includes(query);

      if (catMatch && queryMatch) {
        item.classList.remove('hidden');
        visibleCount++;
      } else {
        item.classList.add('hidden');
      }
    });

    if (countEl) countEl.textContent = `${visibleCount} ${visibleCount === 1 ? 'item' : 'items'}`;
    if (emptyEl) emptyEl.classList.toggle('hidden', visibleCount > 0);
  };

  const openModal = () => {
    modal.hidden = false;
    if (lenisInstance) lenisInstance.stop();
    document.body.style.overflow = 'hidden';
    filterSearch();
    requestAnimationFrame(() => input.focus());
  };

  const closeModal = () => {
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lenisInstance) lenisInstance.start();
    triggerBtn.focus();
  };

  triggerBtn.addEventListener('click', openModal);
  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.hidden) openModal();
      else closeModal();
    } else if (e.key === 'Escape' && !modal.hidden) {
      closeModal();
    }
  });

  input.addEventListener('input', filterSearch);

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      activeCat = chip.dataset.searchCat || 'all';
      chips.forEach((c) => c.classList.toggle('is-active', c === chip));
      filterSearch();
    });
  });

  items.forEach((item) => {
    item.addEventListener('click', () => {
      modal.hidden = true;
      document.body.style.overflow = '';
      if (lenisInstance) lenisInstance.start();
    });
  });
}

/* ---------------------------------------------------------
   6. PROJECT CATEGORY FILTER CHIPS
--------------------------------------------------------- */
function initProjectFilters() {
  const chips = document.querySelectorAll('.project-filter-chip');
  const cards = document.querySelectorAll('[data-project-card]');
  if (chips.length === 0 || cards.length === 0) return;

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const selected = chip.dataset.projectFilter || 'all';

      chips.forEach((c) => {
        const active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-selected', String(active));
      });

      cards.forEach((card) => {
        const cats = (card.dataset.categories || '').split(/\s+/);
        const match = selected === 'all' || cats.includes(selected);
        card.classList.toggle('hidden', !match);
      });

      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.refresh();
    });
  });
}

/* ---------------------------------------------------------
   7. DECORATIVE CUSTOM CURSOR
--------------------------------------------------------- */
function initCustomCursor() {
  if (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 768 ||
    prefersReducedMotion()
  ) {
    return;
  }

  const dot = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  if (!dot || !ring) return;

  let mouseX = -100, mouseY = -100, ringX = -100, ringY = -100;
  let isVisible = false, rafId = null;

  dot.style.opacity = '0';
  ring.style.opacity = '0';

  function animateCursorRing() {
    rafId = null;
    if (!isVisible || document.hidden || prefersReducedMotion() || window.innerWidth < 768) return;

    ringX += (mouseX - ringX) * 0.18;
    ringY += (mouseY - ringY) * 0.18;
    ring.style.left = `${ringX}px`;
    ring.style.top = `${ringY}px`;

    if (Math.abs(mouseX - ringX) > 0.25 || Math.abs(mouseY - ringY) > 0.25) {
      rafId = requestAnimationFrame(animateCursorRing);
    }
  }

  const scheduleRing = () => {
    if (rafId === null && isVisible && !document.hidden && !prefersReducedMotion()) {
      rafId = requestAnimationFrame(animateCursorRing);
    }
  };

  window.addEventListener('mousemove', (e) => {
    if (window.innerWidth < 768 || prefersReducedMotion()) return;
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (!isVisible) {
      ringX = mouseX;
      ringY = mouseY;
      dot.style.opacity = '1';
      ring.style.opacity = '1';
      isVisible = true;
    }

    dot.style.left = `${mouseX}px`;
    dot.style.top = `${mouseY}px`;
    scheduleRing();
  });

  document.addEventListener('mouseleave', () => {
    dot.style.opacity = '0';
    ring.style.opacity = '0';
    isVisible = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  document.querySelectorAll('.hover-target, a, button, label').forEach((el) => {
    el.addEventListener('mouseenter', () => document.body.classList.add('cursor-hover'));
    el.addEventListener('mouseleave', () => document.body.classList.remove('cursor-hover'));
  });
}

/* ---------------------------------------------------------
   8. LENIS SMOOTH SCROLL + SUBTLE REVEALS + ACTIVE NAV
--------------------------------------------------------- */
function initSmoothScrollAndAnimations() {
  const progressBar = document.getElementById('scroll-progress-bar');
  const reduced = prefersReducedMotion();

  if (!reduced && typeof Lenis !== 'undefined') {
    lenisInstance = new Lenis({
      lerp: 0.08,
      duration: 1.15,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
    });

    lenisInstance.on('scroll', ({ scroll, limit }) => {
      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      if (progressBar && limit > 0) {
        const ratio = Math.min(1, Math.max(0, scroll / limit));
        progressBar.style.transform = `scaleX(${ratio})`;
      }
    });

    if (typeof gsap !== 'undefined') {
      gsap.ticker.add((time) => lenisInstance.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      function raf(time) {
        lenisInstance.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }
  } else if (progressBar) {
    window.addEventListener(
      'scroll',
      () => {
        const scrollTop = window.scrollY;
        const limit = document.documentElement.scrollHeight - window.innerHeight;
        if (limit > 0) {
          progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, scrollTop / limit))})`;
        }
      },
      { passive: true }
    );
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;

      e.preventDefault();
      if (lenisInstance) {
        lenisInstance.scrollTo(targetEl, {
          offset: -72,
          duration: 1.15,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        });
      } else {
        targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      }
    });
  });

  if (!reduced && typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);

    document.querySelectorAll('.reveal-section').forEach((section) => {
      const header = section.querySelector('.reveal-section-header');
      const items = section.querySelectorAll('.reveal-stagger-item');

      if (header) {
        gsap.to(header, {
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: 'power3.out',
          onComplete: () => {
            header.classList.add('is-revealed');
            gsap.set(header, { clearProps: 'transform' });
          },
          scrollTrigger: { trigger: header, start: 'top 92%', once: true },
        });
      }

      if (items.length > 0) {
        items.forEach((el, idx) => {
          gsap.to(el, {
            opacity: 1,
            y: 0,
            duration: 0.45,
            delay: Math.min(idx * 0.06, 0.2),
            ease: 'power3.out',
            onComplete: () => {
              el.classList.add('is-revealed');
              gsap.set(el, { clearProps: 'transform' });
            },
            scrollTrigger: { trigger: el, start: 'top 92%', once: true },
          });
        });
      }
    });

    const timelineContainer = document.getElementById('timeline-container');
    const timelineSpine = document.getElementById('timeline-progress-spine');
    const nodeDots = document.querySelectorAll('.timeline-node-dot');

    if (timelineContainer && timelineSpine) {
      gsap.to(timelineSpine, {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: timelineContainer,
          start: 'top 72%',
          end: 'bottom 68%',
          scrub: 0.4,
          onUpdate: (self) => {
            const p = self.progress;
            nodeDots.forEach((dot, idx) => {
              const threshold = idx / Math.max(1, nodeDots.length - 0.5);
              dot.classList.toggle('node-lit', p >= threshold);
            });
          },
        },
      });
    }

    const navLinks = document.querySelectorAll('.nav-link-item');
    const navSectionMap = {
      about: 'about',
      mindset: 'mindset',
      'what-i-do': 'mindset',
      'tech-stack': 'tech-stack',
      'ai-interests': 'tech-stack',
      projects: 'projects',
      education: 'education',
      contact: 'contact',
    };

    document.querySelectorAll('section[id], footer[id]').forEach((sec) => {
      const mappedNav = navSectionMap[sec.id] || sec.id;
      ScrollTrigger.create({
        trigger: sec,
        start: sec.id === 'contact' ? 'top 78%' : 'top 45%',
        end: 'bottom 45%',
        onEnter: () => setActiveNav(mappedNav, navLinks),
        onEnterBack: () => setActiveNav(mappedNav, navLinks),
      });
    });

    const syncBottomContactNav = () => {
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 28;
      if (atBottom) setActiveNav('contact', navLinks);
    };
    if (lenisInstance) {
      lenisInstance.on('scroll', ({ scroll, limit }) => {
        if (limit > 0 && scroll >= limit - 28) setActiveNav('contact', navLinks);
      });
    }
    window.addEventListener('scroll', syncBottomContactNav, { passive: true });
  } else {
    document.querySelectorAll('.reveal-section-header, .reveal-stagger-item').forEach((el) => {
      el.classList.add('is-revealed');
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    const spine = document.getElementById('timeline-progress-spine');
    if (spine) spine.style.transform = 'scaleY(1)';
    document.querySelectorAll('.timeline-node-dot').forEach((dot) => dot.classList.add('node-lit'));
  }
}

function setActiveNav(id, navLinks) {
  navLinks.forEach((link) => {
    link.classList.toggle('active-nav', link.dataset.nav === id);
  });
}

/* ---------------------------------------------------------
   9. MOBILE MENU TOGGLE
--------------------------------------------------------- */
function initMobileMenu() {
  const btn = document.getElementById('mobile-menu-btn');
  const menu = document.getElementById('mobile-menu');
  if (!btn || !menu) return;

  btn.addEventListener('click', () => {
    const isHidden = menu.classList.toggle('hidden');
    btn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.querySelectorAll('.mobile-nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      menu.classList.add('hidden');
      btn.setAttribute('aria-expanded', 'false');
    });
  });
}

/* ---------------------------------------------------------
   9. BACK TO TOP
--------------------------------------------------------- */
function initBackToTop() {
  const topBtn = document.getElementById('back-to-top');

  if (topBtn) {
    topBtn.addEventListener('click', () => {
      if (lenisInstance) lenisInstance.scrollTo(0, { duration: 1.2 });
      else window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }
}

/* ---------------------------------------------------------
   11. THREE.JS 3D PHYSICS TECH SPHERES
--------------------------------------------------------- */
function initTechStack3DSpheres() {
  if (typeof THREE === 'undefined') return;
  const container = document.getElementById('tech-spheres-canvas');
  if (!container) return;

  const techList = [
    { name: 'Python', accent: '#FF9F43', r: 0.94 },
    { name: 'Java', accent: '#FF7A1A', r: 0.84 },
    { name: 'JavaScript', accent: '#FBBF24', r: 0.90 },
    { name: 'HTML', accent: '#FB923C', r: 0.82 },
    { name: 'CSS', accent: '#F59E0B', r: 0.82 },
    { name: 'React', accent: '#FF9F43', r: 0.94 },
    { name: 'Git & GitHub', accent: '#EA580C', r: 0.88 },
    { name: 'Agentic AI', accent: '#FF7A1A', r: 1.00 },
    { name: 'LLMs', accent: '#F59E0B', r: 0.92 },
    { name: 'RAG', accent: '#FDBA74', r: 0.86 },
    { name: 'Machine Learning', accent: '#FF9F43', r: 0.92 },
    { name: 'Deep Learning', accent: '#FF7A1A', r: 0.90 },
  ];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, container.clientWidth / (container.clientHeight || 1), 0.1, 100);
  camera.position.z = 14;

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight || 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const orangeLight = new THREE.PointLight(0xff7a1a, 2.3, 40);
  orangeLight.position.set(-8, 6, 10);
  scene.add(orangeLight);

  const amberLight = new THREE.PointLight(0xff9f43, 2.0, 40);
  amberLight.position.set(8, -5, 10);
  scene.add(amberLight);

  function createTechTexture(label, accent) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#1C1612');
    grad.addColorStop(0.5, '#0F0E0D');
    grad.addColorStop(1, '#1A1612');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(512, 128);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    const fontSize = label.length > 12 ? 30 : label.length > 8 ? 35 : 42;
    ctx.fillStyle = '#F5F5F5';
    ctx.font = `bold ${fontSize}px "Inter", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16;
    ctx.fillText(label, 256, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function getBounds() {
    const vFov = (camera.fov * Math.PI) / 180;
    const height = 2 * Math.tan(vFov / 2) * camera.position.z;
    const width = height * camera.aspect;
    return { x: width / 2 - 1.1, y: height / 2 - 1.1, z: 2.2 };
  }
  let bounds = getBounds();

  const spheres = [];
  const disposableResources = [];

  techList.forEach((item, i) => {
    const geo = new THREE.SphereGeometry(item.r, 32, 32);
    const tex = createTechTexture(item.name, item.accent);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.25,
      metalness: 0.35,
      emissive: new THREE.Color(item.accent),
      emissiveIntensity: 0.08,
    });
    disposableResources.push(geo, tex, mat);

    const mesh = new THREE.Mesh(geo, mat);
    const cols = 4;
    const col = i % cols;
    const row = Math.floor(i / cols);
    mesh.position.set(
      (col - 1.5) * 2.6 + (Math.random() - 0.5) * 0.5,
      (1 - row) * 2.3 + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 1.5
    );

    scene.add(mesh);
    spheres.push({
      mesh,
      r: item.r,
      vx: (Math.random() - 0.5) * 0.055,
      vy: (Math.random() - 0.5) * 0.055,
      vz: (Math.random() - 0.5) * 0.02,
      rotSpeed: 0.004 + Math.random() * 0.006,
    });
  });

  const mouseWorld = new THREE.Vector3(999, 999, 0);
  let isPointerInside = false;

  function updatePointer(clientX, clientY) {
    const rect = container.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / (rect.width || 1)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / (rect.height || 1)) * 2 + 1;
    mouseWorld.set(ndcX * (bounds.x + 1.1), ndcY * (bounds.y + 1.1), 0);
  }

  container.addEventListener('mousemove', (e) => {
    isPointerInside = true;
    updatePointer(e.clientX, e.clientY);
  });
  container.addEventListener('mouseleave', () => { isPointerInside = false; });
  container.addEventListener('click', (e) => {
    updatePointer(e.clientX, e.clientY);
    spheres.forEach((s) => {
      const dx = s.mesh.position.x - mouseWorld.x;
      const dy = s.mesh.position.y - mouseWorld.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
      if (dist < 4.5) {
        const force = (4.5 - dist) * 0.065;
        s.vx += (dx / dist) * force;
        s.vy += (dy / dist) * force;
      }
    });
  });

  const renderFrame = () => renderer.render(scene, camera);

  const stepAndRender = () => {
    for (let i = 0; i < spheres.length; i++) {
      const a = spheres[i];
      if (isPointerInside) {
        const dx = a.mesh.position.x - mouseWorld.x;
        const dy = a.mesh.position.y - mouseWorld.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
        if (dist < a.r + 1.9) {
          const push = (a.r + 1.9 - dist) * 0.018;
          a.vx += (dx / dist) * push;
          a.vy += (dy / dist) * push;
        }
      }

      a.mesh.position.x += a.vx;
      a.mesh.position.y += a.vy;
      a.mesh.position.z += a.vz;
      a.vx *= 0.992; a.vy *= 0.992; a.vz *= 0.985;

      if (Math.abs(a.vx) < 0.008) a.vx += (Math.random() - 0.5) * 0.004;
      if (Math.abs(a.vy) < 0.008) a.vy += (Math.random() - 0.5) * 0.004;

      if (a.mesh.position.x > bounds.x) { a.mesh.position.x = bounds.x; a.vx *= -0.88; }
      if (a.mesh.position.x < -bounds.x) { a.mesh.position.x = -bounds.x; a.vx *= -0.88; }
      if (a.mesh.position.y > bounds.y) { a.mesh.position.y = bounds.y; a.vy *= -0.88; }
      if (a.mesh.position.y < -bounds.y) { a.mesh.position.y = -bounds.y; a.vy *= -0.88; }
      if (a.mesh.position.z > bounds.z) { a.mesh.position.z = bounds.z; a.vz *= -0.85; }
      if (a.mesh.position.z < -bounds.z) { a.mesh.position.z = -bounds.z; a.vz *= -0.85; }

      for (let j = i + 1; j < spheres.length; j++) {
        const b = spheres[j];
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dy = b.mesh.position.y - a.mesh.position.y;
        const dz = b.mesh.position.z - a.mesh.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
        const minDist = a.r + b.r + 0.08;
        if (dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist, ny = dy / dist, nz = dz / dist;
          a.mesh.position.x -= nx * overlap; a.mesh.position.y -= ny * overlap; a.mesh.position.z -= nz * overlap;
          b.mesh.position.x += nx * overlap; b.mesh.position.y += ny * overlap; b.mesh.position.z += nz * overlap;
          const dot = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz;
          if (dot > 0) {
            const impulse = dot * 0.85;
            a.vx -= impulse * nx; a.vy -= impulse * ny; a.vz -= impulse * nz;
            b.vx += impulse * nx; b.vy += impulse * ny; b.vz += impulse * nz;
          }
        }
      }
      a.mesh.rotation.y += a.rotSpeed;
    }
    renderer.render(scene, camera);
  };

  const onResize = () => {
    if (!container) return;
    const width = container.clientWidth;
    const height = container.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    bounds = getBounds();
    renderFrame();
  };
  window.addEventListener('resize', onResize);

  createVisibilityAnimationController(container, stepAndRender, renderFrame, () => {
    window.removeEventListener('resize', onResize);
    disposableResources.forEach((res) => res.dispose());
    renderer.dispose();
  });
}
