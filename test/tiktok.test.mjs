import assert from 'node:assert/strict';
import test from 'node:test';
import { getProfile } from '../src/tiktok.ts';

const jsonScript = (id, value) => `<script id="${id}">${JSON.stringify(value)}</script>`;

function withFetch(routes, run) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).hostname, 'www.tiktok.com');
    return routes.some(([part]) => String(url).includes(part)) ? routes.find(([part]) => String(url).includes(part))[1]() : new Response('not found', { status: 404 });
  };
  return run().finally(() => { globalThis.fetch = original; });
}

test('direct HTML yields a complete profile', () => withFetch([
  ['/@demo', () => new Response(jsonScript('__UNIVERSAL_DATA_FOR_REHYDRATION__', { __DEFAULT_SCOPE__: { 'webapp.user-detail': { userInfo: { user: { uniqueId: 'demo', nickname: 'NV Demo' }, stats: { followerCount: 300, videoCount: 10, friendCount: 4 } } } } }))],
], async () => {
  const profile = await getProfile('@demo');
  assert.equal(profile.user.nickname, 'NV Demo');
  assert.deepEqual([profile.stats.followerCount, profile.stats.videoCount, profile.stats.friendCount], [300, 10, 4]);
  assert.equal(profile.partial, false);
}));

test('WAF fallback uses the TikTok embed page with real available stats', () => withFetch([
  ['/embed/@demo', () => new Response(jsonScript('__FRONTITY_CONNECT_STATE__', { source: { data: { '/embed/@demo': { userInfo: { uniqueId: 'demo', nickname: 'NV Demo', avatarThumbUrl: 'https://img', followerCount: 4008, followingCount: 24, heartCount: 121900 } } } } }))],
  ['/@demo', () => new Response('<html>SlardarWAF Please wait...</html>')],
], async () => {
  const profile = await getProfile('demo');
  assert.equal(profile.partial, true);
  assert.equal(profile.user.avatarLarger, 'https://img');
  assert.equal(profile.stats.followerCount, 4008);
  assert.equal(profile.stats.heartCount, 121900);
  assert.equal(profile.stats.videoCount, null);
}));

test('no readable TikTok data means an error, never a fake profile', () => withFetch([
  ['/embed/@demo', () => new Response('<html>No profile</html>')],
  ['/@demo', () => new Response('<html>SlardarWAF Please wait...</html>')],
], async () => {
  await assert.rejects(getProfile('demo'), { code: 'TIKTOK_BLOCKED' });
}));

test('embed with nested userInfo.user + userInfo.stats is read, including video count', () => withFetch([
  ['/embed/@demo', () => new Response(jsonScript('__FRONTITY_CONNECT_STATE__', { source: { data: { '/embed/@demo': { userInfo: { user: { uniqueId: 'Demo', nickname: 'NV Demo', avatarThumbUrl: 'https://img' }, stats: { followerCount: 150, followingCount: 2, heartCount: 9, videoCount: 12 } } } } } }))],
  ['/@demo', () => new Response('<html>SlardarWAF Please wait...</html>', { status: 200 })],
], async () => {
  const profile = await getProfile('demo');
  assert.equal(profile.user.avatarLarger, 'https://img');
  assert.deepEqual([profile.stats.followerCount, profile.stats.videoCount], [150, 12]);
}));

test('statsV2 string counts are accepted when stats is missing', () => withFetch([
  ['/@demo', () => new Response(jsonScript('__UNIVERSAL_DATA_FOR_REHYDRATION__', { __DEFAULT_SCOPE__: { 'webapp.user-detail': { userInfo: { user: { uniqueId: 'demo', nickname: 'NV Demo' }, statsV2: { followerCount: '1200', videoCount: '30', heartCount: '5000' } } } } }))],
], async () => {
  const profile = await getProfile('demo');
  assert.equal(profile.stats.followerCount, 1200);
  assert.equal(profile.stats.videoCount, 30);
}));

test('HTTP 403 from the profile page falls back to embed; redirects are followed', () => {
  let hits = 0;
  return withFetch([
    ['/embed/@demo', () => (hits++ === 0
      ? new Response(null, { status: 302, headers: { location: 'https://www.tiktok.com/embed/@demo?lang=id' } })
      : new Response(jsonScript('__FRONTITY_CONNECT_STATE__', { source: { data: { x: { userInfo: { uniqueId: 'demo', nickname: 'NV Demo', followerCount: 320 } } } } })))],
    ['/@demo', () => new Response('Access Denied', { status: 403 })],
  ], async () => {
    const profile = await getProfile('demo', { parallel: true });
    assert.equal(profile.stats.followerCount, 320);
  });
});

test('redirect to a non-TikTok host is refused', () => withFetch([
  ['/embed/@demo', () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } })],
  ['/@demo', () => new Response('x', { status: 403 })],
], async () => {
  await assert.rejects(getProfile('demo'));
}));

test('blocked on both pages reports TIKTOK_BLOCKED', () => withFetch([
  ['/embed/@demo', () => new Response('<html>wafchallenge</html>')],
  ['/@demo', () => new Response('<html>SlardarWAF</html>')],
], async () => {
  await assert.rejects(getProfile('demo'), { code: 'TIKTOK_BLOCKED' });
}));

test('404 profile page reports TIKTOK_NOT_FOUND', () => withFetch([
  ['/@demo', () => new Response('nope', { status: 404 })],
], async () => {
  await assert.rejects(getProfile('demo'), { code: 'TIKTOK_NOT_FOUND' });
}));
