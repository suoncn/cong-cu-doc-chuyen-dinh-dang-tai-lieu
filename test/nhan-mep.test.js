import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tiLeGiay, timMep } from '../src/nhan-mep.js';

const W = 240;
const H = 320;
const goc = [{ x: 40, y: 42 }, { x: 200, y: 36 }, { x: 212, y: 280 }, { x: 30, y: 274 }];
function ve(nen, giay) {
  const a = new Uint8Array(W * H);
  let s = 7;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const trong = goc.every((p, i) => {
        const q = goc[(i + 1) % 4];
        return (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) > 0;
      });
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const chu = trong && y > 80 && y < 240 && y % 12 < 3 && x > 60 && x < 180 && x % 7 < 5;
      a[y * W + x] = (chu ? 60 : trong ? giay : nen) + (s % 9);
    }
  return a;
}
for (const [ten, nen, giay] of [['nền tối', 70, 225], ['nền sáng', 185, 225]])
  test(`tìm bốn góc giấy, ${ten}`, () => {
    const m = timMep(ve(nen, giay), W, H);
    assert.ok(m);
    m.goc.forEach((p, i) => assert.ok(Math.hypot(p.x * W - goc[i].x, p.y * H - goc[i].y) < 6, `góc ${i}: ${p.x * W}, ${p.y * H}`));
  });
test('nền trơn thì không nhận bừa', () => assert.equal(timMep(new Uint8Array(W * H).fill(128), W, H), null));
test('gần A4 thì lấy đúng A4', () => assert.ok(Math.abs(tiLeGiay([{ x: 0, y: 0 }, { x: 210, y: 0 }, { x: 210, y: 300 }, { x: 0, y: 300 }], 210, 300) - 210 / 297) < 0.01));
