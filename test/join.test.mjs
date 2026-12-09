import assert from 'node:assert/strict';
import test from 'node:test';
import { nicknameEligible, getGeneration } from '../src/eligibility.ts';

test('Gen follows the documented ranges inclusively', () => {
  for (const [count, expected] of [[99, ''], [100, 'Gen 3'], [200, 'Gen 3'], [201, ''], [299, ''], [300, 'Gen 2'], [500, 'Gen 2'], [501, ''], [999, ''], [1000, 'Gen 1'], [4008, 'Gen 1'], [null, '']]) {
    assert.equal(getGeneration(count), expected, String(count));
  }
});

test('only Neveryon/NV nicknames pass', () => {
  for (const nickname of ['ＮＶ Ryu', 'N e v e r y o n', 'Neveryone', '𝙉𝙀𝙑𝙀𝙍𝙔𝙊𝙉 | 𝐎𝐅𝐂', 'nv']) assert.equal(nicknameEligible(nickname), true, nickname);
  for (const nickname of ['Canvas', 'Envy', '', null]) assert.equal(nicknameEligible(nickname), false, String(nickname));
});
