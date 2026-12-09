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

  // Info modal: centered in the viewport, closes via backdrop, ×, or Escape.
  const infoButton = document.querySelector('.btn-secondary');
  const modal = $('modalInfo');
  if (infoButton && modal) {
    const setModal = (open) => {
      modal.classList.toggle('open', open);
      modal.setAttribute('aria-hidden', open ? 'false' : 'true');
      document.body.classList.toggle('no-scroll', open);
      document.documentElement.classList.toggle('no-scroll', open);
    };
    infoButton.addEventListener('click', (event) => { event.preventDefault(); setModal(true); });
    $('modalInfoClose')?.addEventListener('click', () => setModal(false));
    modal.addEventListener('click', (event) => { if (event.target === modal) setModal(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modal.classList.contains('open')) setModal(false);
    });
  }

  // Hero explore button: smooth, eased scroll to the 3-generation list (centered, clear of the fixed nav).
  // Native `behavior: 'smooth'` lasts only ~0.4 s and varies per browser, so the easing is done here.
  function smoothScrollTo(targetY, duration = 1100) {
    const startY = window.scrollY;
    const distance = targetY - startY;
    if (Math.abs(distance) < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, targetY); return; }
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // easeInOutCubic
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto'; // CSS `scroll-behavior: smooth` would fight every frame
    let startTime = null;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((type) => window.addEventListener(type, cancel, { passive: true, once: true }));
    const step = (now) => {
      if (startTime === null) startTime = now;
      const t = Math.min((now - startTime) / duration, 1);
      window.scrollTo(0, startY + distance * ease(t));
      if (t < 1 && !cancelled) { requestAnimationFrame(step); return; }
      root.style.scrollBehavior = previous;
    };
    requestAnimationFrame(step);
  }
  const exploreButton = document.querySelector('.btn-explore');
  exploreButton?.addEventListener('click', (event) => {
    event.preventDefault();
    const target = $('generasi');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    // Center the section in the viewport; fall back to its top when it is taller than the screen.
    const centered = rect.top + window.scrollY - Math.max(0, (window.innerHeight - rect.height) / 2);
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    smoothScrollTo(Math.max(0, Math.min(centered, maxY)));
  });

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
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value));
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }
  // ---------- Member directory: cari, filter generasi, urutkan, halaman ----------
  const PAGE_SIZE = 12;
  const state = { all: [], gen: 'all', sort: 'followers', query: '', page: 1 };

  // Huruf bergaya (𝙉𝙑, ＮＶ, ...) dilipat ke huruf biasa supaya pencarian & urutan A-Z konsisten.
  const fold = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function numeric(value) {
    const n = Number(value);
    return value === null || value === undefined || value === '' || !Number.isFinite(n) ? null : n;
  }

  function visibleMembers() {
    const q = fold(state.query).replace(/^@/, '');
    let list = state.all.filter((m) => (state.gen === 'all' || m.generation === state.gen)
      && (!q || m._name.includes(q) || m._user.includes(q)));
    const key = { followers: 'followers', likes: 'likes', videos: 'videos' }[state.sort];
    list = list.slice().sort((a, b) => {
      if (state.sort === 'name') return a._name.localeCompare(b._name, 'id') || a._user.localeCompare(b._user);
      const x = numeric(a[key]), y = numeric(b[key]);
      if (x === null && y === null) return a._name.localeCompare(b._name, 'id');
      if (x === null) return 1; // data kosong selalu di bawah
      if (y === null) return -1;
      return y - x || a._name.localeCompare(b._name, 'id');
    });
    return list;
  }

  function memberCard(member, index) {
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
  }

  // 1 … 4 5 6 … 20
  function pageList(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const set = new Set([1, total, current - 1, current, current + 1]);
    if (current <= 3) { set.add(2); set.add(3); set.add(4); }
    if (current >= total - 2) { set.add(total - 1); set.add(total - 2); set.add(total - 3); }
    const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const out = [];
    nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) out.push('…'); out.push(n); });
    return out;
  }

  function renderMembers({ scroll = false } = {}) {
    const root = $('verifiedMembers');
    const pager = $('memberPager');
    const count = $('memberCount');
    const list = visibleMembers();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), pages);
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = list.slice(start, start + PAGE_SIZE);

    if (!list.length) {
      root.innerHTML = '<p class="members-empty">Tidak ada member yang cocok.</p>';
      count.textContent = '';
    } else {
      root.innerHTML = slice.map(memberCard).join('');
      count.textContent = `Menampilkan ${start + 1}–${start + slice.length} dari ${list.length} member`;
    }

    if (pages <= 1) { pager.hidden = true; pager.innerHTML = ''; }
    else {
      pager.hidden = false;
      pager.innerHTML =
        `<button type="button" class="mdir-page nav" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button>`
        + pageList(state.page, pages).map((n) => n === '…'
          ? '<span class="mdir-gap" aria-hidden="true">…</span>'
          : `<button type="button" class="mdir-page${n === state.page ? ' active' : ''}" data-page="${n}" ${n === state.page ? 'aria-current="page"' : ''}>${n}</button>`).join('')
        + `<button type="button" class="mdir-page nav" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button>`;
    }

    if (scroll) {
      const top = $('verified').getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  function setupMemberControls() {
    const controls = $('memberControls');
    controls.hidden = false;

    let timer = 0;
    $('memberSearch').addEventListener('input', (event) => {
      window.clearTimeout(timer);
      const value = event.target.value;
      timer = window.setTimeout(() => { state.query = value; state.page = 1; renderMembers(); }, 120);
    });

    const bindChips = (id, attr, key) => $(id).addEventListener('click', (event) => {
      const chip = event.target.closest('.mdir-chip');
      if (!chip) return;
      state[key] = chip.dataset[attr];
      state.page = 1;
      $(id).querySelectorAll('.mdir-chip').forEach((c) => {
        const on = c === chip;
        c.classList.toggle('active', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderMembers();
    });
    bindChips('memberGenFilter', 'gen', 'gen');
    bindChips('memberSort', 'sort', 'sort');

    $('memberPager').addEventListener('click', (event) => {
      const btn = event.target.closest('.mdir-page');
      if (!btn || btn.disabled) return;
      state.page = Number(btn.dataset.page);
      renderMembers({ scroll: true });
    });
  }

  async function loadMembers() {
    const root = $('verifiedMembers');
    if (!root) return;
    try {
      const response = await fetch('/api/members', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      // Error dari server bisa berupa objek ({error:{code,message}}), jangan dijadikan teks.
      if (!response.ok || !data?.success || !Array.isArray(data.members)) throw new Error('Daftar member tidak tersedia.');
      if (!data.members.length) {
        root.innerHTML = '<p class="members-empty">Belum ada member</p>';
        return;
      }
      state.all = data.members.map((m) => ({ ...m, _name: fold(m.nickname), _user: fold(m.username) }));
      setupMemberControls();
      renderMembers();
    } catch (error) {
      root.innerHTML = '<p class="members-empty">Daftar member tidak tersedia.</p>';
    }
  }
  loadMembers();
})();
