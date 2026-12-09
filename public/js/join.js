(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  function showStep(step) {
    document.querySelectorAll('.step-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `step${step}`));
    document.querySelectorAll('.step-dot').forEach((dot, index) => dot.classList.toggle('active', index < step));
    const progress = $('stepProgress');
    if (progress) progress.style.width = `${((step - 1) / 2) * 100}%`;
  }
  // Pesan error bisa berupa string (API kita) atau objek {code,message} (error platform Vercel).
  function messageOf(value, fallback) {
    if (typeof value === 'string' && value) return value;
    if (value && typeof value === 'object') {
      const text = [value.code, value.message].filter((part) => typeof part === 'string' && part).join(': ');
      if (text) return text;
    }
    return fallback;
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
    showStep(1);
    $('resultMessage').textContent = 'Memeriksa akun TikTok…';
    $('profileModal').showModal();
    try {
      const response = await fetch(`/api/join?username=${encodeURIComponent(username)}`, { method: 'POST', headers: { Accept: 'application/json' } });
      const raw = await response.text();
      let payload = null;
      try { payload = JSON.parse(raw); } catch { /* bukan JSON */ }
      if (!response.ok || !payload || !payload.success) {
        const reason = messageOf(payload && payload.error, '');
        throw new Error(reason || `Server /api/join gagal (HTTP ${response.status}). Coba lagi beberapa saat lagi.`);
      }
      $('resultUsername').textContent = `@${payload.username}`;
      $('resultNickname').textContent = payload.nickname || '-';
      const profile = payload.profile || {};
      const avatar = $('resultAvatar');
      const source = /^https:\/\//i.test(profile.avatar) ? profile.avatar : '/images/logo.png';
      avatar.src = source;
      avatar.hidden = false;
      const display = value => Number.isSafeInteger(value) ? value.toLocaleString('id-ID') : '—';
      $('resultGeneration').textContent = profile.generation || 'Belum masuk Gen';
      $('statFollowers').textContent = display(profile.followers);
      $('statFriends').textContent = display(profile.friends);
      $('statLikes').textContent = display(profile.likes);
      $('statVideos').textContent = display(payload.videos);
      const group = $('joinGroupBtn');
      group.removeAttribute('href');
      if (payload.eligible) group.href = profile.groupUrl;
      group.textContent = `Gabung ${profile.generation || 'Grup'}`;
      $('resultMessage').textContent = payload.message;
      $('continueToGroup').disabled = !payload.eligible;
      if ($('profileModal').open) showStep(2);
    } catch (error) {
      $('resultMessage').textContent = error.message || 'Gagal memeriksa akun TikTok.';
    } finally {
      $('checkProfileBtn').disabled = false;
      $('checkProfileBtn').textContent = 'Periksa Akun';
    }
  }
  $('checkProfileBtn').addEventListener('click', checkProfile);
  $('ttUsername').addEventListener('keydown', (event) => { if (event.key === 'Enter') checkProfile(); });
  $('profileModal').addEventListener('close', () => {
    showStep(1);
    $('ttUsername').focus();
  });
  $('continueToGroup').addEventListener('click', () => { if (!$('continueToGroup').disabled) {
      $('resultMessage').textContent = '';
      showStep(3);
      $('joinGroupBtn').focus();
    } });
})();
