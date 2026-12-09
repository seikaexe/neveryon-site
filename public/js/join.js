(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = { username: '', nickname: '', passed: false };
  function showStep(step) {
    document.querySelectorAll('.step-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `step${step}`));
    document.querySelectorAll('.step-dot').forEach((dot, index) => dot.classList.toggle('active', index < step));
    const progress = $('stepProgress');
    if (progress) progress.style.width = `${((step - 1) / 2) * 100}%`;
  }
  // Sama dengan src/eligibility.ts. Keputusan akhir (nickname + minimal 10 video) ada di server.
  function nicknameEligible(nickname) {
    const text = String(nickname || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (text.replace(/[^a-z0-9]/g, '').includes('neveryon')) return true;
    return /(?<![a-z])nv(?![a-z])/.test(text);
  }
  function messageOf(value, fallback) {
    return typeof value === 'string' && value ? value : fallback;
  }
  async function checkProfile() {
    let username = String($('ttUsername').value || '').trim().replace(/^@+/, '');
    const match = username.match(/tiktok\.com\/@([^/?#]+)/i);
    if (match) username = match[1];
    username = username.split(/[/?#]/)[0];
    $('profileErrorMsg').textContent = '';
    $('checkProfileBtn').disabled = true;
    $('checkProfileBtn').textContent = 'Memeriksa...';
    if (!username) {
      $('profileErrorMsg').textContent = 'Username TikTok wajib diisi.';
      $('checkProfileBtn').disabled = false;
      $('checkProfileBtn').textContent = 'Periksa Akun';
      return;
    }
    try {
      const response = await fetch(`/api/join?username=${encodeURIComponent(username)}`, { headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(messageOf(payload && payload.error, 'Akun tidak memenuhi syarat seleksi.'));
      state.username = payload.username;
      state.nickname = payload.nickname;
      state.passed = nicknameEligible(payload.nickname);
      $('resultUsername').textContent = `@${payload.username}`;
      $('resultNickname').textContent = payload.nickname;
      $('resultMessage').textContent = 'Nickname dan jumlah video memenuhi kriteria seleksi.';
      $('continueToGroup').disabled = !state.passed;
      $('resultErrorMsg').textContent = '';
      showStep(2);
    } catch (error) {
      $('profileErrorMsg').textContent = error.message || 'Gagal memeriksa akun TikTok.';
    } finally {
      $('checkProfileBtn').disabled = false;
      $('checkProfileBtn').textContent = 'Periksa Akun';
    }
  }
  $('checkProfileBtn').addEventListener('click', checkProfile);
  $('ttUsername').addEventListener('keydown', (event) => { if (event.key === 'Enter') checkProfile(); });
  $('backToUsername').addEventListener('click', () => showStep(1));
  $('continueToGroup').addEventListener('click', () => { if (state.passed && nicknameEligible(state.nickname)) showStep(3); });
})();
