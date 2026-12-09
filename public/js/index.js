(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);

  // Loader is decorative only: it must never block the page indefinitely.
  function dismissPageLoader() {
    const loader = $('pageLoader');
    if (!loader) return;
    loader.classList.add('fade-out');
    document.body.classList.remove('no-scroll');
    document.documentElement.classList.remove('no-scroll');
    window.setTimeout(() => loader.remove(), 450);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', dismissPageLoader, { once: true });
  } else {
    dismissPageLoader();
  }
  // Fallback for delayed or failed resources.
  window.setTimeout(dismissPageLoader, 1200);

  // Glass click / typing sound now lives in assets/js/sound.js (shared by all pages).

  // Info modal closes only when the user clicks the empty/backdrop area.
  const infoButton = document.querySelector('.btn-secondary');
  const modal = $('modalInfo');
  if (infoButton && modal) {
    infoButton.addEventListener('click', (event) => {
      event.preventDefault();
      modal.style.display = 'block';
      modal.setAttribute('aria-hidden', 'false');
    });
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modal.style.display === 'block') {
        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');
      }
    });
  }

  // Hero explore button scrolls to generation section.
  const exploreButton = document.querySelector('.btn-explore');
  exploreButton?.addEventListener('click', () => $('explore')?.scrollIntoView({ behavior: 'smooth' }));

  // Generation slider.
  const slides = [...document.querySelectorAll('.slider .slide')];
  let activeSlide = 0;
  const sliderEl = document.querySelector('.slider');
  function showSlide(index, dir = 'next') {
    if (!slides.length) return;
    if (sliderEl) sliderEl.dataset.dir = dir;
    activeSlide = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.remove('active');
      if (i === activeSlide) {
        void slide.offsetWidth; // restart the blur-slide animation
        slide.classList.add('active');
      }
    });
  }
  document.querySelector('.slider .prev')?.addEventListener('click', () => showSlide(activeSlide - 1, 'prev'));
  document.querySelector('.slider .next')?.addEventListener('click', () => showSlide(activeSlide + 1, 'next'));

  // Reveal animation, without blocking page interaction.
  // (CSS used to wait for `.active` while this added `.visible`, so the whole
  // home section stayed invisible. Both classes are added now.)
  const revealItems = document.querySelectorAll('.reveal');
  const showItem = (el) => el.classList.add('visible', 'active');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          showItem(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '0px 0px -6% 0px' });
    revealItems.forEach((item) => observer.observe(item));
    // Safety net: never leave a section hidden if the observer misfires.
    window.setTimeout(() => revealItems.forEach((item) => {
      const r = item.getBoundingClientRect();
      if (r.top < window.innerHeight) showItem(item);
    }), 1500);
  } else {
    revealItems.forEach(showItem);
  }

  function number(value) {
    return new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0));
  }
  function generation(followers) {
    const n = Number(followers || 0);
    if (n >= 1000) return 'Gen 1';
    if (n >= 300 && n <= 500) return 'Gen 2';
    if (n >= 100 && n < 300) return 'Gen 3';
    return 'Belum masuk rentang gen';
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }
  async function loadMembers() {
    const root = $('verifiedMembers');
    if (!root) return;
    try {
      const response = await fetch('/api/members', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      // Error dari server bisa berupa objek ({error:{code,message}}), jangan dijadikan teks.
      if (!response.ok || !data || !data.success || !Array.isArray(data.members) || !data.members.length) {

        root.innerHTML = '<p class="members-empty">Belum ada member</p>';
        return;
      }
      root.innerHTML = data.members.map((member, index) => {
        const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(member.username)}`;
        const avatar = member.avatar || '/images/logo.png';
        return `<article class="verified-member-card" style="--i:${index}">
          <img class="member-avatar" src="${escapeHtml(avatar)}" alt="Foto profil ${escapeHtml(member.nickname)}" loading="lazy" referrerpolicy="no-referrer">
          <div class="member-identity">
            <h3>${escapeHtml(member.nickname)}</h3>
            <p class="member-username">@${escapeHtml(member.username)}</p>
            <span class="member-generation">${escapeHtml(member.generation)}</span>
          </div>
          <div class="member-stats">
            <div><strong>${number(member.followers)}</strong><span>Followers</span></div>
            <div><strong>${number(member.likes)}</strong><span>Like</span></div>
            <div><strong>${number(member.videos)}</strong><span>Video</span></div>
          </div>
          <a class="tiktok-profile-link" href="${profileUrl}" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.6 7.1a6.8 6.8 0 0 1-4.2-1.5v8.1a6.3 6.3 0 1 1-5.4-6.2v3.4a2.9 2.9 0 1 0 2 2.8V2h3.4c.2 2 1.7 3.8 4.2 4.1v1z"/></svg>
            <span>Lihat Profil TikTok</span>
          </a>
        </article>`;
      }).join('');
    } catch (error) {
      root.innerHTML = '<p class="members-empty">Belum ada member</p>';
    }
  }
  loadMembers();
})();
