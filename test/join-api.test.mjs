import assert from 'node:assert/strict';
import test from 'node:test';

const embed = (userInfo) => `<script id="__FRONTITY_CONNECT_STATE__">${JSON.stringify({ source: { data: { '/embed/@demo': { userInfo } } } })}</script>`;
const waf = '<html>SlardarWAF Please wait...</html>';

async function run(username, userInfo) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(String(url).includes('/embed/@') ? embed(userInfo) : waf);
  try {
    const { default: handler } = await import('../api/join.ts');
    let status = 0, body;
    const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; return this; } };
    await handler({ method: 'POST', headers: {}, query: { username } }, res);
    return { status, body };
  } finally {
    globalThis.fetch = original;
  }
}

test('eligible Gen 1 account gets the Gen 1 group link from the embed fallback', async () => {
  const { status, body } = await run('demo', { uniqueId: 'demo', nickname: 'NV Demo', followerCount: 4008, followingCount: 24, heartCount: 121900, avatarThumbUrl: 'https://img' });
  assert.equal(status, 200);
  assert.equal(body.eligible, true);
  assert.equal(body.profile.generation, 'Gen 1');
  assert.equal(body.profile.groupUrl, 'https://chat.whatsapp.com/DBiMHjP7Hid6SB0gm1fax3?s=cl&p=a&iam=2');
  assert.equal(body.videos, null);
  assert.equal(body.profile.followers, 4008);
});

test('nickname without NV and followers outside every Gen get no link', async () => {
  const { body } = await run('demo', { uniqueId: 'demo', nickname: 'Canvas', followerCount: 250 });
  assert.equal(body.eligible, false);
  assert.equal(body.profile.groupUrl, '');
  assert.match(body.message, /Nickname/);
  const outside = await run('demo', { uniqueId: 'demo', nickname: 'NV Demo', followerCount: 250 });
  assert.equal(outside.body.eligible, false);
  assert.match(outside.body.message, /rentang Gen/);
});
