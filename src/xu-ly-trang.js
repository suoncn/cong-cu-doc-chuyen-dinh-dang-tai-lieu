// Ảnh chụp thô + bốn góc -> trang giấy phẳng, sạch, rõ chữ. Chỉ dùng mảng số để chạy được trong luồng riêng.
import { chieu, maTran } from './hinh-hoc.js';
import { timDoCong, timDongChu, timLeXien, traiNgang } from './lam-phang.js';
import { lamSach } from './lam-sach.js';
import { tiLeGiay } from './nhan-mep.js';

const O = 16; // ô lưới khi nội suy toạ độ

/**
 * @param {Uint8ClampedArray} s RGBA
 * @param {{x:number,y:number}[]} goc bốn góc 0..1
 * @returns {{data: Uint8ClampedArray, W: number, H: number, coVat: boolean, cong: number} | null} null khi chiKhiCong mà trang phẳng sẵn
 */
export function xuLyMang(s, w, h, goc, { toiDa = 3000, xoaVat = true, chiKhiCong = false, tiLe = 0 } = {}) {
  const p = goc.map((e) => ({ x: e.x * w, y: e.y * h }));
  const dai = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let r = tiLe || tiLeGiay(p, w, h);
  const caoTrang = Math.max(dai(p[0], p[3]), dai(p[1], p[2]));
  const rongTrang = Math.max(dai(p[0], p[1]), dai(p[3], p[2]));
  const m = maTran(p);

  // Nhìn bản nhỏ để biết các dòng chữ cong thế nào
  const wn = Math.round(Math.min(1000, 1.2 * rongTrang));
  const hn = Math.round(wn / r);
  const chu = timDongChu(xamNan(s, w, h, m, wn, hn), wn, hn);
  const cong = timDoCong(chu, wn, hn);
  const trai = cong && traiNgang(cong.d, (0.9 * Math.max(w, h)) / caoTrang, r);
  if (trai) r *= trai.dai;
  // Các dòng đã phẳng, giờ xem lề hai bên có thẳng đứng không
  const f = trai ? trai.xuoi : (x) => x;
  const xien = timLeXien(chu.dong.map((l) => l.map((p) => ({ x: f(p.x / wn), y: p.y / hn + (cong ? cong.d(p.x / wn, p.y / hn) : 0) }))), chu.cao / wn);
  if (chiKhiCong && !cong && !xien) return null;
  let H = Math.max(caoTrang, rongTrang / r);
  let W = H * r;
  const k = Math.min(1, toiDa / Math.max(W, H));
  [W, H] = [Math.max(8, Math.round(W * k)), Math.max(8, Math.round(H * k))];
  const anh = new Uint8ClampedArray(W * H * 4);
  bienHinhLuoi(s, w, h, anh, W, H, (x, y) => {
    if (xien) x = xien(x, y);
    if (!cong) return chieu(m, x, y);
    const u = trai.nguoc(x);
    let v = y;
    for (let i = 0; i < 4; i++) v = y - cong.d(u, v);
    return chieu(m, u, v);
  });
  const kq = lamSach(anh, W, H, { xoaVat, chu: khungChu(chu, wn, hn, cong, trai, xien) });
  return { data: anh, W, H, cong: cong ? cong.lech : 0, ...kq };
}

/** Phần trang có dòng chữ, theo bề ngang của trang đã phẳng. */
function khungChu({ dong, cao }, w, h, cong, trai, xien) {
  if (dong.length < 3) return null;
  const f0 = trai ? trai.xuoi : (x) => x;
  const thang = (p) => {
    // vị trí trên trang cuối cùng: phẳng, rồi thẳng lề
    const y = p.y / h + (cong ? cong.d(p.x / w, p.y / h) : 0);
    const x = f0(p.x / w);
    return { x: xien ? 2 * x - xien(x, y) : x, y: y - (0.4 * cao) / h };
  };
  const xep = (ds) => ds.sort((a, b) => a - b);
  const d = xep(dong.map((l) => thang(l[0]).x));
  const c = xep(dong.map((l) => thang(l[l.length - 1]).x));
  // Vị trí từng chữ trên trang đã phẳng: các bước dọn dẹp không được xoá những chỗ này.
  const diem = dong.flatMap((l) => l.map(thang));
  return { diem, trai: d[Math.floor(d.length * 0.04)], phai: c[Math.floor(c.length * 0.97)], cao: cao / w };
}

/** Ảnh xám cỡ nhỏ của trang đã nắn theo ma trận m. */
export function xamNan(s, w, h, m, W, H) {
  const ra = new Uint8Array(W * H);
  const [a, b, c, d, e, f, g, k] = m;
  for (let y = 0, o = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++, o++) {
      const u = (x + 0.5) / W;
      const z = 1 / (g * u + k * v + 1);
      const X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + c) * z - 0.5));
      const Y = Math.max(0, Math.min(h - 1.001, (d * u + e * v + f) * z - 0.5));
      const p = X | 0;
      const q = Y | 0;
      const fx = X - p;
      const fy = Y - q;
      const i = (q * w + p) * 4;
      const j = i + w * 4;
      const t = (s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11) * (1 - fx) + (s[i + 4] * 0.3 + s[i + 5] * 0.59 + s[i + 6] * 0.11) * fx;
      const n = (s[j] * 0.3 + s[j + 1] * 0.59 + s[j + 2] * 0.11) * (1 - fx) + (s[j + 4] * 0.3 + s[j + 5] * 0.59 + s[j + 6] * 0.11) * fx;
      ra[o] = t * (1 - fy) + n * fy;
    }
  }
  return ra;
}

/** Biến hình theo hàm toạ độ bất kỳ: tính hàm ở mắt lưới, bên trong ô thì nội suy. */
export function bienHinhLuoi(s, w, h, d, W, H, ham) {
  const A = Math.ceil(W / O) + 1;
  const B = Math.ceil(H / O) + 1;
  const lx = new Float32Array(A * B);
  const ly = new Float32Array(A * B);
  for (let b = 0; b < B; b++)
    for (let a = 0; a < A; a++) {
      const p = ham((a * O + 0.5) / W, (b * O + 0.5) / H);
      lx[b * A + a] = p.x - 0.5;
      ly[b * A + a] = p.y - 0.5;
    }
  for (let y = 0, o = 0; y < H; y++) {
    const b = (y / O) | 0;
    const g = y / O - b;
    for (let a = 0, x = 0; x < W; a++) {
      const i = b * A + a;
      const x0 = lx[i] * (1 - g) + lx[i + A] * g;
      const x1 = lx[i + 1] * (1 - g) + lx[i + 1 + A] * g;
      const y0 = ly[i] * (1 - g) + ly[i + A] * g;
      const y1 = ly[i + 1] * (1 - g) + ly[i + 1 + A] * g;
      const sx = (x1 - x0) / O;
      const sy = (y1 - y0) / O;
      for (let t = 0; t < O && x < W; t++, x++, o += 4) {
        const X0 = x0 + sx * t;
        const Y0 = y0 + sy * t;
        if (X0 < -3 || Y0 < -3 || X0 > w + 2 || Y0 > h + 2) {
          d[o] = d[o + 1] = d[o + 2] = 255; // ngoài ảnh gốc: để trắng, độ đục 0 làm dấu
          continue;
        }
        const X = Math.max(0, Math.min(w - 1.001, X0));
        const Y = Math.max(0, Math.min(h - 1.001, Y0));
        const c = X | 0;
        const e = Y | 0;
        const fx = X - c;
        const fy = Y - e;
        const q = (e * w + c) * 4;
        const j = q + w * 4;
        const k1 = (1 - fx) * (1 - fy), k2 = fx * (1 - fy), k3 = (1 - fx) * fy, k4 = fx * fy;
        d[o] = s[q] * k1 + s[q + 4] * k2 + s[j] * k3 + s[j + 4] * k4;
        d[o + 1] = s[q + 1] * k1 + s[q + 5] * k2 + s[j + 1] * k3 + s[j + 5] * k4;
        d[o + 2] = s[q + 2] * k1 + s[q + 6] * k2 + s[j + 2] * k3 + s[j + 6] * k4;
        d[o + 3] = 255;
      }
    }
  }
}

