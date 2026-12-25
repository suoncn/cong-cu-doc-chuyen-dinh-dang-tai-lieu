// Ước lượng dòng chữ đang nghiêng bao nhiêu độ, ngay trên ảnh nhỏ chưa đọc được chữ:
// xoay đúng góc thì các hàng chữ và khoảng trắng xen kẽ rõ nhất.
import { mo } from './anh.js';

/**
 * @returns {{do: number, ro: number}} do: độ nghiêng, dương là dốc xuống về bên phải; ro: từ 0, trên 1 là rõ
 */
export function nghiengChu(xam, w, h) {
  const nen = mo(xam, w, h, 4);
  const [cx, cy, R] = [w / 2, h / 2, 0.42 * Math.min(w, h)];
  const px = [];
  const py = [];
  const pv = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [a, b] = [x - cx, y - cy];
      if (a * a + b * b > R * R) continue;
      const v = (nen[y * w + x] - xam[y * w + x]) / Math.max(30, nen[y * w + x]);
      if (v > 0.04) px.push(a), py.push(b), pv.push(Math.min(v, 0.25)); // chặn trên để mép bàn, vật tối không lấn chữ
    }
  if (px.length < 300) return { do: 0, ro: 0 };
  const diem = (g) => {
    const [c, s] = [Math.cos(g), Math.sin(g)];
    const o = new Float32Array(Math.ceil(2 * R) + 4);
    for (let i = 0; i < px.length; i++) {
      const t = py[i] * c - px[i] * s + R + 1;
      const k = t | 0;
      const f = t - k;
      o[k] += pv[i] * (1 - f);
      o[k + 1] += pv[i] * f;
    }
    let d = 0;
    for (let i = 2; i < o.length; i++) d += (o[i] - o[i - 2]) ** 2;
    return d;
  };
  const ds = [];
  for (let a = -36; a <= 36; a += 1.5) ds.push([a, diem((a * Math.PI) / 180)]);
  const xep = ds.map((e) => e[1]).sort((a, b) => a - b);
  let [a, v] = ds.reduce((x, y) => (y[1] > x[1] ? y : x));
  for (const b of [a - 0.75, a + 0.75]) {
    const u = diem((b * Math.PI) / 180);
    if (u > v) [a, v] = [b, u];
  }
  return { do: a, ro: v / (xep[xep.length >> 1] || 1) - 1 };
}
