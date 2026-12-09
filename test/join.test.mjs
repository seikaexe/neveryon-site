import assert from 'node:assert/strict';
import test from 'node:test';
import { nicknameEligible, getGeneration } from '../src/eligibility.ts';

test('Gen follows the documented ranges inclusively', () => {
  for (const [count, expected] of [[99, ''], [100, 'Gen 3'], [200, 'Gen 3'], [201, ''], [299, ''], [300, 'Gen 2'], [500, 'Gen 2'], [501, ''], [999, ''], [1000, 'Gen 1'], [4008, 'Gen 1'], [null, '']]) {
    assert.equal(getGeneration(count), expected, String(count));
  }
});

test('only Neveryon/NV nicknames pass', () => {
  for (const nickname of ['ＮＶ Ryu', 'N e v e r y o n', 'Neveryone', '𝙉𝙀𝙑𝙀𝙍𝙔𝙊𝙉 | 𝐎𝐅𝐂', 'nv', '𝙉𝙑', '𝐍𝐕', '𝙉𝙑 Seika', 'Seika𝙉𝙑', '𝐍𝐕・Ryu', '𝙉\u200b𝙑', 'ɴᴠ Ryu', '🅝🅥 Ryu', '𝙉̶𝙑̶']) assert.equal(nicknameEligible(nickname), true, nickname);
  for (const nickname of ['Canvas', 'Envy', '𝙉𝙑𝙓', 'x 𝙉𝙑𝙓', '𝙀𝙣𝙫𝙮', '', null]) assert.equal(nicknameEligible(nickname), false, String(nickname));
});
