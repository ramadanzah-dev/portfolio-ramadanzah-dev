let doomPetPatrol;
const pageLoaderStartedAt = performance.now();

async function cleanupLegacyOfflineFallback() {
  if (!('serviceWorker' in navigator) || !('caches' in window) || !window.isSecureContext) return;

  const legacyWorkerUrl = new URL('./sw.js', window.location.href).href;
  const registrations = await navigator.serviceWorker.getRegistrations();
  const legacyRegistrations = registrations.filter((registration) =>
    [registration.active, registration.waiting, registration.installing]
      .some((worker) => worker?.scriptURL === legacyWorkerUrl),
  );
  const wasControlledByLegacyWorker = navigator.serviceWorker.controller?.scriptURL === legacyWorkerUrl;

  await Promise.all(legacyRegistrations.map((registration) => registration.unregister()));
  const cacheNames = await caches.keys();
  await Promise.all(
    cacheNames
      .filter((cacheName) => cacheName.startsWith('ramadan-zah-offline-'))
      .map((cacheName) => caches.delete(cacheName)),
  );

  if (wasControlledByLegacyWorker) window.location.reload();
}

cleanupLegacyOfflineFallback().catch((error) => {
  console.error('Could not remove the previous offline fallback.', error);
});

function initOfflineNotice() {
  const notice = document.getElementById('offlineNotice');
  const message = document.getElementById('offlineNoticeMessage');
  const retry = document.getElementById('offlineRetry');
  if (!notice || !message || !retry) return;

  const setOffline = (isOffline) => {
    notice.hidden = !isOffline;
    document.body.classList.toggle('has-offline-notice', isOffline);
    if (isOffline) {
      message.textContent = 'Perangkat sedang offline. Beberapa tautan eksternal mungkin tidak tersedia.';
      retry.textContent = 'Coba lagi';
      retry.disabled = false;
    }
  };

  window.addEventListener('offline', () => setOffline(true));
  window.addEventListener('online', () => setOffline(false));
  setOffline(!navigator.onLine);

  retry.addEventListener('click', async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    retry.disabled = true;
    retry.textContent = 'Mengecek...';
    message.textContent = 'Mencoba menghubungkan kembali...';

    try {
      const response = await fetch(window.location.href, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        message.textContent = 'Koneksi belum pulih. Konten yang sudah terbuka tetap bisa dilihat.';
        return;
      }

      window.location.reload();
    } catch {
      message.textContent = 'Koneksi belum pulih. Konten yang sudah terbuka tetap bisa dilihat.';
    } finally {
      window.clearTimeout(timeoutId);
      if (!notice.hidden) {
        retry.disabled = false;
        retry.textContent = 'Coba lagi';
      }
    }
  });
}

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

function initPetToggle() {
  const pet = document.getElementById('doomPet');
  const toggle = document.getElementById('petToggle');
  const trash = document.getElementById('petTrash');
  if (!pet || !toggle || !trash) return;
  const sprite = pet.querySelector('.doom-pet-sprite');
  const trashImage = trash.querySelector('.pet-trash-image');
  if (!sprite || !trashImage) return;

  const storageKey = 'ramadan-zah:doom-pet-hidden';
  let isHidden = false;

  try {
    isHidden = localStorage.getItem(storageKey) === 'true';
  } catch (error) {
    console.warn('Could not read the Doom pet preference from local storage.', error);
  }

  const updatePet = (hidden) => {
    isHidden = hidden;
    pet.hidden = hidden;
    toggle.textContent = hidden ? 'Tampilkan pet' : 'Sembunyikan pet';
    toggle.setAttribute('aria-label', hidden ? 'Tampilkan pet berjalan' : 'Sembunyikan pet berjalan');
    if (doomPetPatrol) {
      if (hidden) doomPetPatrol.pause();
      else doomPetPatrol.play();
    }
  };

  updatePet(isHidden);
  toggle.addEventListener('click', () => {
    isHidden = !isHidden;
    updatePet(isHidden);

    try {
      localStorage.setItem(storageKey, String(isHidden));
    } catch (error) {
      console.warn('Could not save the Doom pet preference to local storage.', error);
    }
  });

  if (typeof gsap === 'undefined') return;

  let drag = null;
  let trashHideTimer;
  let trashFrameIndex = 0;
  let trashAnimationTimer;
  const trashFrames = [
    'trash-transition/Small%20Bin%201%20-%20Animated_0.png',
    'trash-transition/Small%20Bin%201%20-%20Animated_1.png',
    'trash-transition/Small%20Bin%201%20-%20Animated_2.png',
    'trash-transition/Small%20Bin%201%20-%20Animated_3.png',
  ];

  const setTrashTargeted = (targeted) => {
    trash.classList.toggle('is-targeted', targeted);
    if (targeted) {
      if (trashAnimationTimer) return;
      trashAnimationTimer = window.setInterval(() => {
        trashFrameIndex = (trashFrameIndex + 1) % trashFrames.length;
        trashImage.src = trashFrames[trashFrameIndex];
      }, 140);
      return;
    }

    window.clearInterval(trashAnimationTimer);
    trashAnimationTimer = null;
    trashFrameIndex = 0;
    trashImage.src = trashFrames[0];
  };

  const showTrash = () => {
    window.clearTimeout(trashHideTimer);
    trash.hidden = false;
    window.requestAnimationFrame(() => trash.classList.add('is-visible'));
  };

  const hideTrash = () => {
    trash.classList.remove('is-visible');
    setTrashTargeted(false);
    trashHideTimer = window.setTimeout(() => {
      if (!trash.classList.contains('is-visible')) trash.hidden = true;
    }, 240);
  };

  const restoreSprite = () => {
    gsap.to(sprite, {
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      opacity: 1,
      duration: 0.22,
      ease: 'power2.out',
      onComplete: () => {
        if (!isHidden && doomPetPatrol) doomPetPatrol.play();
      },
    });
  };

  const handlePointerDown = (event) => {
    if (isHidden || event.button !== 0) return;
    event.preventDefault();

    const bounds = sprite.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      startLeft: bounds.left,
      startTop: bounds.top,
      isDragging: false,
    };

    if (doomPetPatrol) doomPetPatrol.pause();
    pet.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (!drag.isDragging) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (distance < 6) return;
      drag.isDragging = true;
      pet.classList.add('is-grabbing');
      showTrash();
    }

    const left = event.clientX - drag.offsetX;
    const top = event.clientY - drag.offsetY;
    gsap.set(sprite, {
      x: left - drag.startLeft,
      y: top - drag.startTop,
    });

    const trashBounds = trash.getBoundingClientRect();
    const isOverTrash = event.clientX >= trashBounds.left
      && event.clientX <= trashBounds.right
      && event.clientY >= trashBounds.top
      && event.clientY <= trashBounds.bottom;
    setTrashTargeted(isOverTrash);
  };

  const handlePointerUp = (event, wasCancelled = false) => {
    if (!drag || drag.pointerId !== event.pointerId) return;

    const currentDrag = drag;
    drag = null;
    pet.classList.remove('is-grabbing');

    if (!currentDrag.isDragging) {
      if (doomPetPatrol) doomPetPatrol.play();
      return;
    }

    const trashBounds = trash.getBoundingClientRect();
    const droppedInTrash = !wasCancelled
      && event.clientX >= trashBounds.left
      && event.clientX <= trashBounds.right
      && event.clientY >= trashBounds.top
      && event.clientY <= trashBounds.bottom;

    hideTrash();

    if (!droppedInTrash) {
      restoreSprite();
      return;
    }

    const spriteBounds = sprite.getBoundingClientRect();
    const trashCenterX = trashBounds.left + trashBounds.width / 2;
    const trashCenterY = trashBounds.top + trashBounds.height / 2;
    gsap.to(sprite, {
      x: gsap.getProperty(sprite, 'x') + trashCenterX - (spriteBounds.left + spriteBounds.width / 2),
      y: gsap.getProperty(sprite, 'y') + trashCenterY - (spriteBounds.top + spriteBounds.height / 2),
      rotation: 540,
      scale: 0.2,
      opacity: 0,
      duration: 0.48,
      ease: 'power2.in',
      onComplete: () => {
        gsap.set(sprite, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1 });
        updatePet(true);
        try {
          localStorage.setItem(storageKey, 'true');
        } catch (error) {
          console.warn('Could not save the Doom pet preference from the trash interaction.', error);
        }
      },
    });
  };

  pet.addEventListener('pointerdown', handlePointerDown);
  pet.addEventListener('pointermove', handlePointerMove);
  pet.addEventListener('pointerup', (event) => handlePointerUp(event));
  pet.addEventListener('pointercancel', (event) => handlePointerUp(event, true));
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
    pet.classList.remove('is-facing-left');
    const getMaxX = () => Math.max(0, document.documentElement.clientWidth - pet.offsetWidth);
    let direction = 1;
    let patrol;
    const patrolToNextEdge = () => {
      const maxX = getMaxX();
      const currentX = Math.min(Math.max(Number(gsap.getProperty(pet, 'x')) || 0, 0), maxX);
      gsap.set(pet, { x: currentX });

      if (maxX === 0) {
        doomPetPatrol = null;
        return;
      }

      if ((direction > 0 && currentX >= maxX) || (direction < 0 && currentX <= 0)) {
        direction *= -1;
      }

      pet.classList.toggle('is-facing-left', direction < 0);
      const targetX = direction > 0 ? maxX : 0;
      const fullDuration = Math.max(14, document.documentElement.clientWidth / 42);
      patrol = gsap.to(pet, {
        x: targetX,
        duration: fullDuration * Math.abs(targetX - currentX) / maxX,
        ease: 'none',
        onComplete: () => {
          direction *= -1;
          patrolToNextEdge();
        },
      });
      doomPetPatrol = patrol;
    };

    patrolToNextEdge();
    if (pet.hidden && doomPetPatrol) doomPetPatrol.pause();

    const refreshPatrol = () => {
      const wasPaused = doomPetPatrol?.paused() ?? false;
      if (doomPetPatrol) doomPetPatrol.kill();
      patrolToNextEdge();
      if ((wasPaused || pet.hidden) && doomPetPatrol) doomPetPatrol.pause();
    };
    window.addEventListener('resize', refreshPatrol);

    return () => {
      window.removeEventListener('resize', refreshPatrol);
      if (patrol) patrol.kill();
      if (doomPetPatrol === patrol) doomPetPatrol = null;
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

initPetToggle();
initOfflineNotice();

const dismissPageLoader = () => {
  const delay = Math.max(0, 800 - (performance.now() - pageLoaderStartedAt));
  window.setTimeout(() => {
    const pageLoader = document.getElementById('pageLoader');
    if (pageLoader) {
      pageLoader.classList.add('is-dismissed');
      pageLoader.setAttribute('aria-hidden', 'true');
    }
  }, delay);
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', dismissPageLoader, { once: true });
} else {
  dismissPageLoader();
}

window.addEventListener('load', () => {
  initMobileNav();
  initGSAP();
});
