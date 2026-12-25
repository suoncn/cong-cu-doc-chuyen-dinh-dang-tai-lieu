import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lamSach } from '../src/lam-sach.js';
import { laVanBan } from '../src/loc-chu.js';
import { noiMep } from '../src/noi-mep.js';
import { timMep } from '../src/nhan-mep.js';
import { dungTuDien } from '../src/soat-dau.js';
import { xuLyMang } from '../src/xu-ly-trang.js';

/** Trang giấy trắng có các dòng "chữ" là những ô đen nhỏ; doi(x) là độ cong của dòng. */
function trangChu(W, H, doi = () => 0) {
  const d = new Uint8ClampedArray(W * H * 4).fill(235);
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  const to = (x0, y0, w, h, m) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < W && y < H) for (let k = 0; k < 3; k++) d[(y * W + x) * 4 + k] = m[k] ?? m;
  };
  for (let y = 100; y < H - 100; y += 36) for (let x = 90; x < W - 90; x += 14) if (x % 98 > 14) to(x, Math.round(y + doi(x / W)), 9, 14, [30, 30, 30]);
  return { d, to };
}
const dem = (d, W, x0, y0, x1, y1) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += d[(y * W + x) * 4 + 1] < 128;
  return n;
};
const CA = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

test('sách mở hai trang: chỉ lấy trang ở giữa khung', () => {
  const [w, h] = [320, 240];
  const a = new Uint8Array(w * h);
  const gay = 120;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const giay = y > 20 && y < 220 && x > 4 && x < 300;
      const bong = 1 - 0.6 * Math.exp(-Math.abs(x - gay) / 6);
      const chu = giay && y % 8 < 3 && y > 40 && y < 200 && x % 6 < 4 && ((x > 20 && x < 100) || (x > 140 && x < 285));
      a[y * w + x] = giay ? (chu ? 90 : 225) * bong : 60;
    }
  const m = timMep(a, w, h);
  assert.ok(m?.gay);
  for (const i of [0, 3]) assert.ok(Math.abs(m.goc[i].x * w - gay) < 9, `mép trái ở ${m.goc[i].x * w}`);
  for (const i of [1, 2]) assert.ok(Math.abs(m.goc[i].x * w - 300) < 5);
});

test('dòng chữ cong được nắn thẳng, trang thẳng thì để yên', () => {
  const [W, H] = [1000, 1414];
  const cong = trangChu(W, H, (x) => -40 * Math.sin(Math.PI * Math.min(1, x * 1.3)));
  const r = xuLyMang(cong.d, W, H, CA);
  assert.ok(r.cong > 0.5);
  // Sau khi nắn phải có nhiều hàng trắng hẳn nằm giữa các dòng
  let trang = 0;
  for (let y = 0; y < r.H; y++) trang += dem(r.data, r.W, 80, y, r.W - 80, y + 1) === 0;
  assert.ok(trang > 0.4 * r.H, `chỉ có ${trang}/${r.H} hàng trắng`);
  assert.equal(xuLyMang(trangChu(W, H).d, W, H, CA).cong, 0);
  assert.equal(xuLyMang(trangChu(W, H).d, W, H, CA, { chiKhiCong: true }), null);
});

test('xoá ngón tay ở mép, giữ chữ và giữ ảnh in trên trang', () => {
  const [W, H] = [800, 1100];
  const ve = () => {
    const t = trangChu(W, H);
    for (let y = 460; y < 560; y++) for (let x = 640; x < W; x++) if ((x - 690) ** 2 + (y - 510) ** 2 < 2500 || (x > 690 && Math.abs(y - 510) < 50)) t.to(x, y, 1, 1, [190, 130, 105]);
    t.to(200, 700, 300, 200, [60, 90, 140]);
    return t.d;
  };
  const a = ve();
  const r = lamSach(a, W, H);
  assert.ok(r.coVat);
  assert.equal(dem(a, W, 660, 465, W, 555), 0);
  assert.ok(dem(a, W, 90, 100, 700, 440) > 5000);
  assert.ok(dem(a, W, 220, 720, 480, 880) > 0.9 * 260 * 160);
  const b = ve();
  lamSach(b, W, H, { xoaVat: false });
  let sam = 0;
  for (let x = 700; x < 790; x++) sam += b[(510 * W + x) * 4 + 2] < 200;
  assert.ok(sam > 80, 'tắt xoá thì ngón tay còn nguyên');
});

test('chữ sát mép có nền ngả màu thì không bị xoá', () => {
  const [W, H] = [800, 1100];
  const { d } = trangChu(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 500; x < W; x++) {
      const k = (x - 500) / 300;
      const o = (y * W + x) * 4;
      d[o + 1] *= 1 - 0.18 * k;
      d[o + 2] *= 1 - 0.3 * k;
    }
  const truoc = dem(trangChu(W, H).d, W, 600, 100, 720, 1000);
  lamSach(d, W, H);
  assert.ok(dem(d, W, 600, 100, 720, 1000) > 0.8 * truoc);
});

test('bóng đổ mép sắc lên lề trái không làm mất chữ', () => {
  const [W, H] = [1000, 1414];
  const ve = (bong) => {
    const { d, to } = trangChu(W, H);
    to(30, 100, 4, 16, 30); // số "1" mảnh nằm ngoài lề
    if (bong) for (let y = 0; y < H; y++) for (let x = 0; x < 170; x++) for (let k = 0; k < 3; k++) d[(y * W + x) * 4 + k] *= 0.45;
    return d;
  };
  for (const bong of [false, true]) {
    const r = xuLyMang(ve(bong), W, H, CA);
    const k = r.W / W;
    const con = dem(r.data, r.W, Math.round(85 * k), 0, Math.round(165 * k), r.H) / (k * k);
    const goc = dem(trangChu(W, H).d, W, 85, 0, 165, H);
    assert.ok(con > 0.8 * goc && con < 1.4 * goc, `còn ${Math.round(con)}/${goc}`);
    if (!bong) assert.ok(dem(r.data, r.W, Math.round(26 * k), Math.round(95 * k), Math.round(40 * k), Math.round(122 * k)) > 20);
  }
});

test('mép nhận nhầm cắt ngang các dòng chữ thì được nới ra', () => {
  const [W, H] = [1000, 1414];
  const { d } = trangChu(W, H);
  const sai = [{ x: 0.2, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0.2, y: 1 }];
  const g = noiMep(d, W, H, { goc: sai });
  assert.ok(g[0].x < 0.085 && g[3].x < 0.085, `còn cắt ở ${g[0].x}`);
  assert.deepEqual(noiMep(d, W, H, { goc: CA }), CA);
});

test('lọc dòng không phải văn bản', () => {
  const td = dungTuDien({ am: 'trời:9 nắng:9 hay:9 mưa:9 lưu:9', cap: 'trời nắng' });
  const d = (s) => s.split(' ').map((x) => ({ t: x.split('·')[0], tin: +x.split('·')[1] }));
  for (const s of ['—·77 ”·61 /Zx·17', '///ZZz//Z//Z⁄~·16', 'Z·63 7⁄2·44 Z7·45 ø·60', '\\·72 lÁ·40']) assert.equal(laVanBan(d(s), td, false), false, s);
  for (const s of ['trời·96 nắng·95 hay·90 mưa·96', '18·93', '[snon.tu]·88 “person”·31', '-·90 Lưu:·92 VT,·50 HC.·45']) assert.equal(laVanBan(d(s), td, false), true, s);
  assert.equal(laVanBan(d('4·81 b·92 HN·60'), td, true), false);
  assert.equal(laVanBan(d('trời·96 nắng·95'), td, true), true);
});
