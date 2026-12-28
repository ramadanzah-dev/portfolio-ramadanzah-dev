function initMobileNav() {
  const menuToggle = document.getElementById('menuToggle');
  const primaryNav = document.getElementById('primaryNav');
  const header = document.querySelector('.site-header');
  if (!menuToggle || !primaryNav || !header) return;

  const setMenuOpen = (isOpen) => {
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    menuToggle.setAttribute('aria-label', isOpen ? 'Tutup menu' : 'Buka menu');
    primaryNav.classList.toggle('is-open', isOpen);
  };

  menuToggle.addEventListener('click', () => {
    setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
  });

  primaryNav.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', () => setMenuOpen(false));
  });

  document.addEventListener('click', (event) => {
    if (!header.contains(event.target)) setMenuOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      setMenuOpen(false);
      menuToggle.focus();
    }
  });
}

// Initialize tasteful, 60fps GSAP animations with reduced-motion support
function initGSAP() {
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined' || typeof ScrollToPlugin === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const pet = document.querySelector('.doom-pet');
    if (!pet) return;

    gsap.set(pet, { x: 0, scaleX: 1 });
    let patrol;
    patrol = gsap.to(pet, {
      x: () => Math.max(0, document.documentElement.clientWidth - pet.offsetWidth),
      duration: () => Math.max(14, document.documentElement.clientWidth / 42),
      ease: 'none',
      repeat: -1,
      yoyo: true,
      repeatRefresh: true,
      onRepeat: () => gsap.set(pet, { scaleX: patrol.iteration() % 2 ? 1 : -1 }),
    });

    const refreshPatrol = () => patrol.invalidate();
    window.addEventListener('resize', refreshPatrol);

    return () => {
      window.removeEventListener('resize', refreshPatrol);
      patrol.kill();
    };
  });

  // Always keep reading progress bar functional and lightweight
  const progressBar = document.getElementById('readingProgress');
  if (progressBar) {
    gsap.to(progressBar, {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: {
        start: 'top top',
        end: 'max',
        scrub: true,
      },
    });
  }

  // Smooth scrolling for navigation links
  document.querySelectorAll('.nav-link[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#') return;
      e.preventDefault();
      gsap.to(window, {
        duration: 0.65,
        scrollTo: { y: targetId, offsetY: 64 },
        ease: 'power2.out',
      });
    });
  });

  // Only run motion reveals if user does not prefer reduced motion
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.to('.hero-art-image', {
      yPercent: -7,
      ease: 'none',
      scrollTrigger: {
        trigger: '#hero',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    });

    const intro = gsap.timeline();
    intro.from('.hero-copy > *', {
      y: 28,
      opacity: 0,
      duration: 0.78,
      stagger: 0.14,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    });
    intro.from('.hero-figure', {
      y: 38,
      opacity: 0,
      scale: 0.94,
      rotationY: 8,
      transformPerspective: 900,
      duration: 1.05,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    }, '-=.7');

    gsap.utils.toArray('.section-heading').forEach((heading) => {
      gsap.from(heading, {
        y: 26,
        opacity: 0,
        duration: 0.75,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: heading,
          start: 'top 82%',
          once: true,
        },
      });
    });

    ScrollTrigger.batch('.stagger-card', {
      start: 'top 90%',
      once: true,
      onEnter: (els) =>
        gsap.from(els, {
          y: 32,
          opacity: 0,
          scale: 0.96,
          stagger: 0.12,
          duration: 0.72,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }),
    });

    ScrollTrigger.batch('.timeline-row', {
      start: 'top 90%',
      once: true,
      onEnter: (els) =>
        gsap.from(els, {
          y: 24,
          opacity: 0,
          stagger: 0.1,
          duration: 0.68,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }),
    });
  });

  mm.add('(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)', () => {
    const heroArt = document.querySelector('.hero-art');
    if (!heroArt) return;

    const tilt = (event) => {
      const bounds = heroArt.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      gsap.to(heroArt, {
        rotationX: y * -8,
        rotationY: x * 10,
        transformPerspective: 900,
        duration: 0.35,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    };

    const resetTilt = () => gsap.to(heroArt, {
      rotationX: 0,
      rotationY: 0,
      duration: 0.55,
      ease: 'power3.out',
      overwrite: 'auto',
    });

    heroArt.addEventListener('pointermove', tilt);
    heroArt.addEventListener('pointerleave', resetTilt);

    return () => {
      heroArt.removeEventListener('pointermove', tilt);
      heroArt.removeEventListener('pointerleave', resetTilt);
    };
  });
}

window.addEventListener('load', () => {
  initMobileNav();
  initGSAP();
});
