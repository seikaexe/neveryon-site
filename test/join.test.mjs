import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEligibility, getGeneration } from '../src/eligibility.ts';

test('Gen follows the documented ranges inclusively', () => {
  for (const [count, expected] of [[99, ''], [100, 'Gen 3'], [200, 'Gen 3'], [201, ''], [299, ''], [300, 'Gen 2'], [500, 'Gen 2'], [501, ''], [999, ''], [1000, 'Gen 1'], [null, '']]) {
    assert.equal(getGeneration(count), expected, String(count));
  }
});

test('selection requires readable nickname and at least ten videos', () => {
  const profile = { user: { nickname: 'ＮＶ Ryu' }, stats: { videoCount: 10 } };
  assert.equal(checkEligibility(profile).ok, true);
  assert.equal(checkEligibility({ ...profile, partial: true }).reason, 'unreadable');
  assert.equal(checkEligibility({ ...profile, stats: { videoCount: 9 } }).reason, 'videos');
  assert.equal(checkEligibility({ ...profile, user: { nickname: 'Canvas' } }).reason, 'nickname');
});
