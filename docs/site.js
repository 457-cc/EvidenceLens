(() => {
  const menuBtn = document.querySelector('.menu-btn');
  const links = document.querySelector('.nav-links');
  if (menuBtn && links) {
    menuBtn.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    for (const a of links.querySelectorAll('a')) {
      a.addEventListener('click', () => {
        links.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -25px 0px' });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const closeBtn = lightbox?.querySelector('.lb-close');
  const close = () => {
    lightbox?.classList.remove('open');
    document.body.style.overflow = '';
    if (lightboxImg) lightboxImg.src = '';
  };
  document.querySelectorAll('.img-button').forEach((button) => {
    button.addEventListener('click', () => {
      const src = button.getAttribute('data-full');
      const img = button.querySelector('img');
      if (!src || !lightbox || !lightboxImg) return;
      lightboxImg.src = src;
      lightboxImg.alt = img?.alt || '预览图片';
      lightbox.classList.add('open');
      document.body.style.overflow = 'hidden';
      closeBtn?.focus();
    });
  });
  closeBtn?.addEventListener('click', close);
  lightbox?.addEventListener('click', (event) => {
    if (event.target === lightbox) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && lightbox?.classList.contains('open')) close();
  });
})();
