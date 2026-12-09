(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  function showStep(step) {
    document.querySelectorAll('.step-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `step${step}`));
    document.querySelectorAll('.step-dot').forEach((dot, index) => dot.classList.toggle('active', index < step));
    const progress = $('stepProgress');
    if (progress) progress.style.width = `${((step - 1) / 2) * 100}%`;
  }
  function messageOf(value, fallback) {
    return typeof value === 'string' && value ? value : fallback;
  }
  async function checkProfile() {
    if ($('checkProfileBtn').disabled) return;
    const username = $('ttUsername').value.trim();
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
      const response = await fetch(`/api/join?username=${encodeURIComponent(username)}`, { method: 'POST', headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(messageOf(payload && payload.error, 'Akun tidak memenuhi syarat seleksi.'));
      $('resultUsername').textContent = `@${payload.username}`;
      $('resultNickname').textContent = payload.nickname;
      const profile = payload.profile || {};
      const avatar = $('resultAvatar');
      const source = /^https:\/\//i.test(profile.avatar) ? profile.avatar : '/images/logo.png';
      avatar.src = source;
      avatar.hidden = false;
      const display = value => Number.isSafeInteger(value) ? value.toLocaleString('id-ID') : '—';
      $('resultStats').textContent = `${profile.generation || 'Belum masuk Gen'} · ${display(profile.followers)} pengikut · ${display(profile.friends)} teman · ${display(profile.likes)} suka · ${display(payload.videos)} video`;
      const group = $('joinGroupBtn');
      group.removeAttribute('href');
      if (payload.eligible) group.href = profile.groupUrl;
      group.textContent = `Gabung ${profile.generation || 'Grup'}`;
      $('resultMessage').textContent = payload.message;
      $('continueToGroup').disabled = !payload.eligible;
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
  $('continueToGroup').addEventListener('click', () => { if (!$('continueToGroup').disabled) showStep(3); });
})();
