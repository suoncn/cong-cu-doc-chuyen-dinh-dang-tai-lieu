import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dungTuDien, soatDau, theoHoa } from '../src/soat-dau.js';

const td = dungTuDien({ am: 'kiếm:9 kiểm:20 tra:20 thể:9 thế:9 toàn:9 cộng:5 hoà:6 hỏa:3 xã:3 hội:3', cap: 'kiểm tra|toàn thể|cộng hoà|xã hội|tìm kiếm' });
const chay = (s, tin = 95) => soatDau(s.split(' ').map((t) => ({ t, tin })), td);

test('nhận ra "Kiếm tra" là đọc nhầm của "Kiểm tra", giữ chữ hoa và dấu câu', () => {
  const [a, b] = chay('Kiếm tra,');
  assert.equal(a.nghi, true);
  assert.equal(a.goiY[0], 'Kiểm');
  assert.equal(b.nghi, false);
});
test('từ ghép đúng thì không báo', () => assert.ok(chay('Kiểm tra toàn thể').every((t) => !t.nghi)));
test('hòa và hoà là một', () => assert.ok(chay('Cộng hòa xã hội').every((t) => !t.nghi)));
test('không nối từ qua dấu câu', () => assert.equal(chay('kiếm. tra')[0].nghi, false));
test('máy không chắc thì báo', () => assert.equal(chay('tra', 30)[0].nghi, true));
test('viết hoa theo từ cũ', () => {
  assert.equal(theoHoa('KIẾM', 'kiểm'), 'KIỂM');
  assert.equal(theoHoa('Kiếm', 'kiểm'), 'Kiểm');
});
