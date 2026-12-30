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
      message.textContent = window.portfolioTranslate?.('offlineMessage') || 'Perangkat sedang offline. Beberapa tautan eksternal mungkin tidak tersedia.';
      retry.textContent = window.portfolioTranslate?.('retry') || 'Coba lagi';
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
    retry.textContent = window.portfolioTranslate?.('checking') || 'Mengecek...';
    message.textContent = window.portfolioTranslate?.('reconnecting') || 'Mencoba menghubungkan kembali...';

    try {
      const response = await fetch(window.location.href, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        message.textContent = window.portfolioTranslate?.('offlineRetryFailed') || 'Koneksi belum pulih. Konten yang sudah terbuka tetap bisa dilihat.';
        return;
      }

      window.location.reload();
    } catch {
      message.textContent = window.portfolioTranslate?.('offlineRetryFailed') || 'Koneksi belum pulih. Konten yang sudah terbuka tetap bisa dilihat.';
    } finally {
      window.clearTimeout(timeoutId);
      if (!notice.hidden) {
        retry.disabled = false;
        retry.textContent = window.portfolioTranslate?.('retry') || 'Coba lagi';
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
    menuToggle.setAttribute('aria-label', window.portfolioTranslate?.(isOpen ? 'closeMenu' : 'openMenu') || (isOpen ? 'Tutup menu' : 'Buka menu'));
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
    toggle.textContent = window.portfolioTranslate?.(hidden ? 'showPet' : 'hidePet') || (hidden ? 'Tampilkan pet' : 'Sembunyikan pet');
    toggle.setAttribute('aria-label', window.portfolioTranslate?.(hidden ? 'showPetAria' : 'hidePetAria') || (hidden ? 'Tampilkan pet berjalan' : 'Sembunyikan pet berjalan'));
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

function initLanguage() {
  const translations = {
    id: {
      navAbout: 'Tentang',
      navProjects: 'Proyek',
      navCredentials: 'Pencapaian',
      navExperience: 'Perjalanan',
      contactLink: 'Hubungi',
      openMenu: 'Buka menu',
      closeMenu: 'Tutup menu',
      loading: 'Memuat halaman...',
      offlineTitle: 'Sinyal hilang',
      offlineMessage: 'Perangkat sedang offline. Beberapa tautan eksternal mungkin tidak tersedia.',
      retry: 'Coba lagi',
      checking: 'Mengecek...',
      reconnecting: 'Mencoba menghubungkan kembali...',
      offlineRetryFailed: 'Koneksi belum pulih. Konten yang sudah terbuka tetap bisa dilihat.',
      heroDescription: 'Membangun platform web yang andal, menjaga keamanan sistem jaringan, dan menghubungkan perangkat IoT dengan kebutuhan nyata.',
      viewProjects: 'Lihat proyek',
      profileLabel: 'Profil',
      aboutTitle: 'Tentang saya',
      aboutDescription: 'Sebagai Fullstack Developer, SOC & IoT Engineer, saya merancang aplikasi web yang mudah dikembangkan, termasuk portal institusi dan REST API yang terhubung ke aplikasi mobile. Saya juga mengembangkan sistem IoT dengan telemetri multisensor dan kendali aktuator otomatis untuk pertanian serta peringatan dini lingkungan, sekaligus memantau insiden keamanan, meninjau log sistem, menilai kerentanan, dan mengelola infrastruktur Linux.',
      selectedWork: 'Karya pilihan',
      projectsTitle: 'Proyek unggulan',
      projectCount: '3 sistem pilihan',
      project1Description: 'Sistem kendali iklim otomatis untuk hidroponik. Memantau suhu, kelembapan, cahaya, dan CO₂ melalui multisensor untuk mengatur aktuator secara langsung.',
      project2Description: 'Portal penjaminan mutu dan akreditasi untuk mengelola standar institusi, dokumen pendukung, dan alur audit secara terpusat.',
      project3Description: 'Sistem penjadwalan laboratorium dan absensi berbasis Laravel untuk mengelola jadwal praktikum, data asisten, dan laporan operasional.',
      credentialsTitle: 'Penghargaan, kekayaan intelektual & riset',
      copyrightLabel: '27 April 2026 · Hak Cipta',
      credential1Title: 'Aplikasi Mobile Peringatan Dini Banjir Berbasis IoT dan Pemantauan DAS Bandar Lampung',
      credential1Description: 'Sertifikat Hak Cipta No. EC002026055510.',
      credential2Title: 'Command Center Smart City EWS Bencana Banjir Bandar Lampung',
      credential2Description: 'Sertifikat Hak Cipta No. EC002026055489.',
      publicationLabel: 'Publikasi',
      credential3Title: 'Integrasi Laravel & Android untuk IoT Greenhouse',
      credential3Description: 'doi.org/10.36257/teknika.v20i3.12040 . Terbit di Jurnal Teknika, Vol. 20 No. 3, Oktober 2026, ISSN 2622-3481.',
      awardLabel: 'Akhir 2025 · Penghargaan',
      credential4Title: 'Juara 2 — IoT, Kompetisi Vokasi ASEAN',
      credential4Description: 'Meraih juara dua kategori Internet of Things dalam kompetisi vokasi tingkat ASEAN di Tiongkok.',
      certificationLabel: 'Sertifikasi',
      credential5Title: 'Administrator Jaringan — BNSP / Kominfo',
      credential5Description: 'Sertifikasi kompetensi administrasi jaringan yang mencakup konfigurasi, troubleshooting, dan dasar infrastruktur.',
      experienceTitle: 'Pengalaman & pendidikan',
      educationTitle: 'Sarjana Teknologi Komputer',
      educationDescription: 'Lulus dengan IPK 3,9, berfokus pada rekayasa perangkat lunak, sistem IoT, dan jaringan komputer.',
      role1Title: 'Spesialis Keamanan Siber / SOC',
      role1Organization: 'Instansi pemerintah / daerah, Lampung',
      role1Description: 'Pemantauan ancaman, analisis log, penilaian kerentanan, dan penguatan infrastruktur Linux.',
      role2Title: 'Developer Web & IoT',
      role2Organization: 'Proyek agroteknologi',
      role2Description: 'Membangun kendali iklim otomatis, REST API, dan dashboard pemantauan langsung untuk sistem hidroponik dan greenhouse.',
      role3Title: 'Asisten Laboratorium & Developer Sistem Kampus',
      role3Description: 'Mendukung kegiatan praktikum dan mengembangkan aplikasi Laravel internal untuk penjadwalan lab serta dokumentasi penjaminan mutu.',
      footerTitle: 'Mari terhubung',
      footerDescription: 'Terbuka untuk berdiskusi tentang rekayasa fullstack, keamanan siber, dan sistem IoT.',
      hidePet: 'Sembunyikan pet',
      showPet: 'Tampilkan pet',
      hidePetAria: 'Sembunyikan pet berjalan',
      showPetAria: 'Tampilkan pet berjalan',
      copyright: '© 2026 RAMADAN ZAH. Hak cipta dilindungi.',
    },
    en: {
      navAbout: 'About',
      navProjects: 'Projects',
      navCredentials: 'Achievements',
      navExperience: 'Journey',
      contactLink: 'Contact',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      loading: 'Loading page...',
      offlineTitle: 'Connection lost',
      offlineMessage: 'You are offline. Some external links may be unavailable.',
      retry: 'Try again',
      checking: 'Checking...',
      reconnecting: 'Trying to reconnect...',
      offlineRetryFailed: 'The connection is not restored yet. Existing content remains available.',
      heroDescription: 'Building reliable web platforms, protecting network security, and connecting IoT devices to real-world needs.',
      viewProjects: 'View projects',
      profileLabel: 'Profile',
      aboutTitle: 'About me',
      aboutDescription: 'As a Fullstack Developer, SOC & IoT Engineer, I design maintainable web applications, including institutional portals and REST APIs connected to mobile apps. I also build IoT systems with multisensor telemetry and automatic actuator control for agriculture and environmental early warning, while monitoring security incidents, reviewing system logs, assessing vulnerabilities, and managing Linux infrastructure.',
      selectedWork: 'Selected work',
      projectsTitle: 'Featured projects',
      projectCount: '3 featured systems',
      project1Description: 'An automated climate control system for hydroponics. It monitors temperature, humidity, light, and CO₂ through multiple sensors to control actuators directly.',
      project2Description: 'A quality assurance and accreditation portal for centrally managing institutional standards, supporting documents, and audit workflows.',
      project3Description: 'A Laravel-based laboratory scheduling and attendance system for managing practical sessions, assistant data, and operational reports.',
      credentialsTitle: 'Awards, intellectual property & research',
      copyrightLabel: '27 April 2026 · Copyright',
      credential1Title: 'Mobile Application for IoT-Based Flood Early Warning and Bandar Lampung Watershed Monitoring',
      credential1Description: 'Copyright certificate No. EC002026055510.',
      credential2Title: 'Bandar Lampung Flood Disaster Smart City EWS Command Center',
      credential2Description: 'Copyright certificate No. EC002026055489.',
      publicationLabel: 'Publication',
      credential3Title: 'Laravel & Android Integration for IoT Greenhouse',
      credential3Description: 'doi.org/10.36257/teknika.v20i3.12040. Published in Jurnal Teknika, Vol. 20 No. 3, October 2026, ISSN 2622-3481.',
      awardLabel: 'Late 2025 · Award',
      credential4Title: '2nd Place — IoT, ASEAN Vocational Competition',
      credential4Description: 'Won second place in the Internet of Things category at an ASEAN-level vocational competition in China.',
      certificationLabel: 'Certification',
      credential5Title: 'Network Administrator — BNSP / Ministry of Communication and Digital Affairs',
      credential5Description: 'Professional network administration competency covering configuration, troubleshooting, and infrastructure fundamentals.',
      experienceTitle: 'Experience & education',
      educationTitle: 'Bachelor of Computer Technology',
      educationDescription: 'Graduated with a 3.9 GPA, with a focus on software engineering, IoT systems, and computer networking.',
      role1Title: 'Cyber Security Specialist / SOC',
      role1Organization: 'Government / regional institution, Lampung',
      role1Description: 'Threat monitoring, log analysis, vulnerability assessment, and Linux infrastructure hardening.',
      role2Title: 'Web & IoT Developer',
      role2Organization: 'Agrotechnology project',
      role2Description: 'Built automatic climate control, REST APIs, and real-time monitoring dashboards for hydroponic and greenhouse systems.',
      role3Title: 'Laboratory Assistant & Campus Systems Developer',
      role3Description: 'Supported practical activities and developed internal Laravel applications for laboratory scheduling and quality assurance documentation.',
      footerTitle: 'Let’s connect',
      footerDescription: 'Open to conversations about fullstack engineering, cybersecurity, and IoT systems.',
      hidePet: 'Hide pet',
      showPet: 'Show pet',
      hidePetAria: 'Hide walking pet',
      showPetAria: 'Show walking pet',
      copyright: '© 2026 RAMADAN ZAH. All rights reserved.',
    },
  };

  let language = 'id';
  try {
    const savedLanguage = localStorage.getItem('ramadan-zah:language');
    if (savedLanguage === 'id' || savedLanguage === 'en') language = savedLanguage;
  } catch (error) {
    console.warn('Could not read the language preference.', error);
  }

  const applyLanguage = (nextLanguage) => {
    language = nextLanguage;
    document.documentElement.lang = language;
    document.title = language === 'en'
      ? 'RAMADAN ZAH — Fullstack Developer, SOC & IoT Engineer'
      : 'RAMADAN ZAH — Fullstack Developer, SOC & IoT Engineer';

    document.querySelectorAll('[data-i18n]').forEach((element) => {
      const key = element.dataset.i18n;
      if (translations[language][key] !== undefined) {
        element.textContent = translations[language][key];
      }
    });

    document.querySelectorAll('[data-i18n-aria-label]').forEach((element) => {
      const key = element.dataset.i18nAriaLabel;
      if (translations[language][key] !== undefined) {
        element.setAttribute('aria-label', translations[language][key]);
      }
    });

    document.querySelectorAll('[data-language]').forEach((button) => {
      const isActive = button.dataset.language === language;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    const menuToggle = document.getElementById('menuToggle');
    if (menuToggle) {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-label', translations[language][isOpen ? 'closeMenu' : 'openMenu']);
    }

    const petToggle = document.getElementById('petToggle');
    if (petToggle) {
      const petHidden = document.getElementById('doomPet')?.hidden;
      petToggle.textContent = translations[language][petHidden ? 'showPet' : 'hidePet'];
      petToggle.setAttribute('aria-label', translations[language][petHidden ? 'showPetAria' : 'hidePetAria']);
    }

    try {
      localStorage.setItem('ramadan-zah:language', language);
    } catch (error) {
      console.warn('Could not save the language preference.', error);
    }
  };

  document.querySelectorAll('[data-language]').forEach((button) => {
    button.addEventListener('click', () => applyLanguage(button.dataset.language));
  });

  window.portfolioTranslate = (key) => translations[language][key] ?? key;
  applyLanguage(language);
}

initLanguage();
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
