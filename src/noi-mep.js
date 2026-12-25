// Kiểm tra lại mép trang trên ảnh lớn: dòng chữ nào chạy vắt qua mép thì mép đó sai
// (thường là mép bóng tay, bóng điện thoại đổ lên giấy), phải nới ra cho đủ chữ.
import { chieu, maTran } from './hinh-hoc.js';
import { timDongChu } from './lam-phang.js';

const NGOAI = 0.25; // nhìn rộng ra mỗi bên một phần tư trang
const TREN = 0.15; // và thêm chừng này ở trên, dưới

/**
 * @param {Uint8ClampedArray} s RGBA
 * @param {{goc: {x:number,y:number}[], gay?: boolean}} mep kết quả của timMep
 * @returns {{x:number,y:number}[]} bốn góc, có thể đã nới
 */
export function noiMep(s, w, h, { goc }) {
  let g = goc;
  for (let lan = 0; lan < 2; lan++) {
    const moi = noiMotLan(s, w, h, g);
    if (!moi) break;
    g = moi;
  }
  return g;
}

function noiMotLan(s, w, h, goc) {
  const p = goc.map((e) => ({ x: e.x * w, y: e.y * h }));
  const m = maTran(p);
  const dai = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const [rong, cao] = [(dai(p[0], p[1]) + dai(p[3], p[2])) / 2, (dai(p[0], p[3]) + dai(p[1], p[2])) / 2];
  const W0 = Math.min(1000, 1.2 * rong); // bề ngang phần trong mép
  const W = Math.round(W0 * (1 + 2 * NGOAI));
  const H0 = (W0 * cao) / rong;
  const H = Math.round(H0 * (1 + 2 * TREN));
  const xam = new Uint8Array(W * H);
  for (let y = 0, o = 0; y < H; y++)
    for (let x = 0; x < W; x++, o++) {
      const u = (x + 0.5) / W0 - NGOAI;
      const v = (y + 0.5) / H0 - TREN;
      const z = m[6] * u + m[7] * v + 1;
      const X = ((m[0] * u + m[1] * v + m[2]) / z) | 0;
      const Y = ((m[3] * u + m[4] * v + m[5]) / z) | 0;
      if (z < 0.2 || X < 0 || Y < 0 || X >= w || Y >= h) xam[o] = 255;
      else {
        const i = (Y * w + X) * 4;
        xam[o] = s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11;
      }
    }
  const { dong: moiDong, cao: co } = timDongChu(xam, W, H);
  const [Y0, Y1] = [TREN * H0, (1 + TREN) * H0];
  const giuaY = (d) => d[d.length >> 1].y;
  const dong = moiDong.filter((d) => giuaY(d) > Y0 && giuaY(d) < Y1);
  if (dong.length < 4) return null;
  const [T, P] = [NGOAI * W0, (1 + NGOAI) * W0];
  const c = co / W0;
  const u = [0, 1];
  for (const [i, trong] of [[0, (x) => x >= T], [1, (x) => x <= P]]) {
    const xa = [];
    let ngang = 0; // số dòng có mặt ở vùng sát mép
    for (const d of dong) {
      const n = d.filter((e) => trong(e.x)).length;
      const dau = i ? d[d.length - 1].x : d[0].x;
      if (n >= 3 && Math.abs(dau - (i ? P : T)) < 0.3 * W0) ngang++;
      if (n >= 3 && d.length - n >= 1 && !trong(dau)) xa.push(dau);
    }
    if (xa.length < 2 || xa.length < 0.12 * ngang) continue;
    xa.sort((a, b) => a - b);
    const x = i ? xa[xa.length - 1] : xa[0];
    u[i] = x / W0 - NGOAI + (i ? 2.6 : -2.6) * c;
  }
  // Dòng chữ nằm hẳn trên mép trên hoặc dưới mép dưới, mà nền giấy liền một mạch tới đó
  const v = [0, 1];
  const nen = (x, y) => {
    let m = 0;
    for (let b = -2; b <= 2; b++) for (let a = -3; a <= 3; a++) m = Math.max(m, xam[Math.max(0, Math.min(H - 1, Math.round(y) + b * 3)) * W + Math.max(0, Math.min(W - 1, Math.round(x) + a * 3))]);
    return m;
  };
  for (const [i, bien] of [[0, Y0], [1, Y1]]) {
    for (const d of moiDong) {
      // tính cả dòng bị mép cắt ngang
      const ys = d.map((e) => e.y).sort((a, b) => a - b);
      const y = ys[Math.floor((ys.length - 1) * (i ? 0.9 : 0.1))];
      if ((i ? y < bien - 1.2 * co : y - co > bien + 0.6 * co) || d.length < 5 || d[0].x < T || d[d.length - 1].x > P) continue;
      const x = (d[0].x + d[d.length - 1].x) / 2;
      const goc = nen(x, bien + (i ? -1 : 1) * 3 * co);
      let lien = goc > 40;
      for (let t = 0; t <= 1 && lien; t += 0.1) {
        const n = nen(x, bien + (y - bien) * t);
        lien = n < 250 && n > 0.72 * goc;
      }
      if (lien) v[i] = i ? Math.max(v[i], (y + 2.6 * co) / H0 - TREN) : Math.min(v[i], (y - 2.6 * co) / H0 - TREN);
    }
  }
  if (u[0] === 0 && u[1] === 1 && v[0] === 0 && v[1] === 1) return null;
  // không nới quá khung hình
  const kep = (U, V, U0, V0) => {
    for (let k = 0; k <= 20; k++) {
      const q = chieu(m, U + ((U0 - U) * k) / 20, V + ((V0 - V) * k) / 20);
      if (q.x >= 0 && q.y >= 0 && q.x <= w && q.y <= h) return q;
    }
    return chieu(m, U0, V0);
  };
  const moi = [kep(u[0], v[0], 0, 0), kep(u[1], v[0], 1, 0), kep(u[1], v[1], 1, 1), kep(u[0], v[1], 0, 1)];
  return moi.map((q) => ({ x: Math.max(0, Math.min(1, q.x / w)), y: Math.max(0, Math.min(1, q.y / h)) }));
}
