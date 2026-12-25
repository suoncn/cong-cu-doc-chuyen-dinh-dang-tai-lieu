// Nhận bốn mép tờ giấy trong ảnh chụp rồi nắn thành hình chữ nhật.
import { mo, net, sangXam, taoCanvas } from './anh.js';

/** Cạnh dài của ảnh thu nhỏ dùng để dò mép. */
export const CO_DO = 320;

/**
 * Dò mép giấy trên ảnh xám nhỏ (cạnh dài khoảng 320 điểm).
 * @returns {{goc: {x:number,y:number}[], diem: number} | null}
 *   goc theo thứ tự trên trái, trên phải, dưới phải, dưới trái, toạ độ 0..1; diem 0..1 là độ chắc chắn
 */
export function timMep(xam, w, h) {
  const m = mo(mo(xam, w, h, 1), w, h, 1);
  const n = w * h;
  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  const lon = new Float32Array(n);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = m[i - w - 1], b = m[i - w], c = m[i - w + 1], d = m[i - 1], e = m[i + 1], f = m[i + w - 1], g = m[i + w], k = m[i + w + 1];
      gx[i] = c + 2 * e + k - a - 2 * d - f;
      gy[i] = f + 2 * g + k - a - 2 * b - c;
      lon[i] = Math.hypot(gx[i], gy[i]);
    }
  // chỉ giữ đỉnh của biên, để nét mảnh
  const bien = [];
  const laBien = new Uint8Array(n);
  const mau = [];
  for (let i = 0; i < n; i += 7) mau.push(lon[i]);
  mau.sort((a, b) => a - b);
  const nguong = Math.max(14, mau[Math.floor(mau.length * 0.8)] * 0.7);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (lon[i] < nguong) continue;
      const ngang = Math.abs(gx[i]) > Math.abs(gy[i]);
      const [t, s] = ngang ? [i - 1, i + 1] : [i - w, i + w];
      if (lon[i] >= lon[t] && lon[i] > lon[s]) {
        bien.push(i);
        laBien[i] = 1;
      }
    }
  if (bien.length < 60) return null;
  // độ mạnh của biên rõ trong ảnh, để vân gỗ hay hoa văn mờ không lấn mép giấy
  const xep = bien.map((i) => lon[i]).sort((a, b) => a - b);
  const manh = Math.min(80, xep[Math.floor(xep.length * 0.85)]); // chặn trên: chữ đen đậm hơn mép giấy trên bàn sáng màu

  // Biến đổi Hough, mỗi điểm chỉ bỏ phiếu cho các góc gần hướng biên của nó.
  // Hướng có dấu: mặt trong của giấy sáng hơn, nên mép trái và mép phải tách riêng.
  const G = 180; // 2 độ mỗi bậc, đủ 360 độ
  const D = Math.ceil(Math.hypot(w, h));
  const phieu = new Float32Array(G * (2 * D + 1));
  const cs = Array.from({ length: G }, (_, t) => [Math.cos((t * 2 * Math.PI) / G), Math.sin((t * 2 * Math.PI) / G)]);
  for (const i of bien) {
    const x = i % w;
    const y = (i / w) | 0;
    const t0 = Math.round((Math.atan2(gy[i], gx[i]) / (2 * Math.PI)) * G);
    const nang = 0.12 + 0.88 * Math.min(1, lon[i] / manh) ** 1.5;
    for (let dt = -5; dt <= 5; dt++) {
      const t = (t0 + dt + G) % G;
      phieu[t * (2 * D + 1) + Math.round(x * cs[t][0] + y * cs[t][1]) + D] += nang;
    }
  }
  // Bốn phía theo hướng pháp tuyến (chỉ vào trong giấy): trái 0°, trên 90°, phải 180°, dưới 270°
  const phia = [0, 45, 90, 135].map((tam) => {
    const ung = [];
    for (let dt = -19; dt <= 19; dt++) {
      const t = (tam + dt + G) % G;
      for (let r = 1; r < 2 * D; r++) {
        const o = t * (2 * D + 1) + r;
        const v = phieu[o] + 0.5 * (phieu[o - 1] + phieu[o + 1]);
        if (v > 9) ung.push({ v, t, r: r - D });
      }
    }
    ung.sort((a, b) => b.v - a.v);
    const chon = [];
    for (const u of ung) {
      if (chon.every((c) => Math.min(Math.abs(c.t - u.t), G - Math.abs(c.t - u.t)) > 4 || Math.abs(c.r - u.r) > 5)) chon.push(u);
      if (chon.length >= 9) break;
    }
    return chon.map((u) => ({ a: cs[u.t][0], b: cs[u.t][1], r: u.r }));
  });
  // Mép giấy có thể nằm ngoài khung hình.
  phia[0].push({ a: 1, b: 0, r: 1, khung: 1 });
  phia[1].push({ a: 0, b: 1, r: 1, khung: 1 });
  phia[2].push({ a: -1, b: 0, r: -(w - 2), khung: 1 });
  phia[3].push({ a: 0, b: -1, r: -(h - 2), khung: 1 });

  const giao = (p, q) => {
    const d = p.a * q.b - q.a * p.b;
    if (Math.abs(d) < 0.3) return null;
    return { x: (p.r * q.b - q.r * p.b) / d, y: (p.a * q.r - q.a * p.r) / d };
  };
  // Tỉ lệ cạnh có biên thật nằm bên dưới, đúng hướng.
  const nho = new Map();
  const bam = (p, q, k, khoa) => {
    if (k.khung) return 0.32;
    const s = `${khoa}:${p.x | 0},${p.y | 0},${q.x | 0},${q.y | 0}`;
    if (nho.has(s)) return nho.get(s);
    const L = Math.hypot(q.x - p.x, q.y - p.y);
    let co = 0;
    const N = Math.max(12, (L / 3) | 0);
    for (let j = 0; j < N; j++) {
      const f = 0.03 + (0.94 * j) / (N - 1);
      const x = p.x + (q.x - p.x) * f;
      const y = p.y + (q.y - p.y) * f;
      for (const o of [0, 1, -1, 2, -2]) {
        const X = Math.round(x + k.a * o);
        const Y = Math.round(y + k.b * o);
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const i = Y * w + X;
        if (laBien[i] && gx[i] * k.a + gy[i] * k.b > 0.8 * lon[i]) {
          co += 0.15 + 0.85 * Math.min(1, lon[i] / manh);
          break;
        }
      }
    }
    nho.set(s, co / N);
    return co / N;
  };
  const ung = [];
  const trong = (p) => p && p.x > -0.04 * w && p.x < 1.04 * w && p.y > -0.04 * h && p.y < 1.04 * h;
  for (const T of phia[1])
    for (const L of phia[0]) {
      const tl = giao(T, L);
      if (!trong(tl)) continue;
      for (const R of phia[2]) {
        const tr = giao(T, R);
        if (!trong(tr) || tr.x - tl.x < 0.25 * w) continue;
        for (const B of phia[3]) {
          if ((T.khung | 0) + (L.khung | 0) + (R.khung | 0) + (B.khung | 0) > 2) continue;
          const br = giao(B, R);
          const bl = giao(B, L);
          if (!trong(br) || !trong(bl) || br.x - bl.x < 0.25 * w || bl.y - tl.y < 0.25 * h || br.y - tr.y < 0.25 * h) continue;
          const dt = Math.abs((br.x - tl.x) * (bl.y - tr.y) - (bl.x - tr.x) * (br.y - tl.y)) / 2 / n;
          if (dt < 0.15) continue;
          const c = [bam(tl, tr, T, 'T'), bam(tr, br, R, 'R'), bam(bl, br, B, 'B'), bam(tl, bl, L, 'L')];
          const tb = (c[0] + c[1] + c[2] + c[3]) / 4;
          const kem = Math.min(...c);
          const diem = tb * 0.7 + kem * 0.3 + 0.12 * Math.sqrt(dt);
          ung.push({ diem, tb, goc: [tl, tr, br, bl] });
        }
      }
    }
  if (!ung.length) return null;
  // Chữ và bảng phải nằm trong tờ giấy: khung nào bỏ nhiều nét đậm ra ngoài thì bị trừ điểm.
  // Nhờ vậy không chọn nhầm khung bảng ở giữa trang.
  const dam = bien.filter((i) => lon[i] > 0.45 * manh);
  const buoc = Math.max(1, Math.floor(dam.length / 500));
  let tot = null;
  ung.sort((a, b) => b.diem - a.diem);
  for (const u of ung.slice(0, 150)) {
    let ngoai = 0;
    let tong = 0;
    for (let j = 0; j < dam.length; j += buoc, tong++) {
      const x = dam[j] % w;
      const y = (dam[j] / w) | 0;
      for (let k = 0; k < 4; k++) {
        const p = u.goc[k];
        const q = u.goc[(k + 1) % 4];
        if ((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) < -3 * Math.hypot(q.x - p.x, q.y - p.y)) {
          ngoai++;
          break;
        }
      }
    }
    u.diem -= (0.6 * ngoai) / tong;
    if (!tot || u.diem > tot.diem) tot = u;
  }
  if (tot.tb < 0.35) return null;
  const kep = (v) => Math.max(0, Math.min(1, v));
  return { goc: tot.goc.map((p) => ({ x: kep(p.x / w), y: kep(p.y / h) })), diem: Math.min(1, tot.tb) };
}

/** Dò mép từ video, ảnh hoặc canvas. */
export function timMepTuNguon(nguon, dem) {
  const w0 = nguon.videoWidth || nguon.naturalWidth || nguon.width;
  const h0 = nguon.videoHeight || nguon.naturalHeight || nguon.height;
  if (!w0 || !h0) return null;
  const k = CO_DO / Math.max(w0, h0);
  const c = dem || taoCanvas(1, 1);
  const [w, h] = [Math.round(w0 * k), Math.round(h0 * k)];
  if (c.width !== w || c.height !== h) (c.width = w), (c.height = h);
  const g = net(c);
  g.imageSmoothingQuality = 'medium';
  g.drawImage(nguon, 0, 0, w, h);
  return timMep(sangXam(g.getImageData(0, 0, w, h).data), w, h);
}

/** Ma trận biến hình vuông đơn vị thành tứ giác p (4 điểm). */
export function maTran(p) {
  const [a, b, c, d] = p;
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
  const m = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / m;
  const h = (dx1 * dy3 - dx3 * dy1) / m;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h];
}

/** Tỉ lệ rộng/cao thật của tờ giấy, tính từ phối cảnh; gần khổ A4 thì lấy đúng A4. */
export function tiLeGiay(p, w, h) {
  // Zhang & He: suy ra tiêu cự từ hai điểm tụ, giả sử tâm ảnh ở giữa khung
  const q = p.map((e) => [e.x - w / 2, e.y - h / 2]);
  const [m1, m2, m4, m3] = q; // tl, tr, br, bl
  const cheo = (a, b, c) => a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]);
  const k2 = cheo(m1, m4, m3) / cheo(m2, m4, m3);
  const k3 = cheo(m1, m4, m2) / cheo(m3, m4, m2);
  const n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1];
  const n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1];
  const dai = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let r = (dai(p[0], p[1]) + dai(p[3], p[2])) / (dai(p[0], p[3]) + dai(p[1], p[2]));
  if (Math.abs(n2[2]) > 0.03 && Math.abs(n3[2]) > 0.03) {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
    const co = Math.max(w, h);
    if (f2 > (0.5 * co) ** 2 && f2 < (3 * co) ** 2) {
      const v = (a) => (a[0] ** 2 + a[1] ** 2) / f2 + a[2] ** 2;
      const s = Math.sqrt(v(n2) / v(n3));
      if (s > 0.4 * r && s < 2.5 * r) r = s;
    }
  }
  for (const c of [210 / 297, 297 / 210]) if (Math.abs(r / c - 1) < 0.14) return c;
  return Math.max(0.2, Math.min(5, r));
}

/**
 * Cắt tờ giấy theo bốn góc và nắn phẳng.
 * @param {HTMLCanvasElement} c ảnh gốc
 * @param {{x:number,y:number}[]} goc toạ độ 0..1
 * @param {number} [toiDa] cạnh dài tối đa của ảnh ra
 */
export function nanPhang(c, goc, toiDa = 3260) {
  const [w, h] = [c.width, c.height];
  const p = goc.map((e) => ({ x: e.x * w, y: e.y * h }));
  const dai = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const r = tiLeGiay(p, w, h);
  let H = Math.max(dai(p[0], p[3]), dai(p[1], p[2]), Math.max(dai(p[0], p[1]), dai(p[3], p[2])) / r);
  let W = H * r;
  const k = Math.min(1, toiDa / Math.max(W, H));
  [W, H] = [Math.max(8, Math.round(W * k)), Math.max(8, Math.round(H * k))];
  const vao = net(c).getImageData(0, 0, w, h).data;
  const ra = taoCanvas(W, H);
  const g = net(ra);
  const anh = g.createImageData(W, H);
  bienHinh(vao, w, h, anh.data, W, H, maTran(p));
  g.putImageData(anh, 0, 0);
  return ra;
}

export function bienHinh(s, w, h, d, W, H, m) {
  const [a, b, c, e, f, g, k, l] = m;
  for (let y = 0, o = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++, o += 4) {
      const u = (x + 0.5) / W;
      const z = 1 / (k * u + l * v + 1);
      const X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + c) * z - 0.5));
      const Y = Math.max(0, Math.min(h - 1.001, (e * u + f * v + g) * z - 0.5));
      const x0 = X | 0;
      const y0 = Y | 0;
      const fx = X - x0;
      const fy = Y - y0;
      const i = (y0 * w + x0) * 4;
      const j = i + w * 4;
      const p = (1 - fx) * (1 - fy), q = fx * (1 - fy), r = (1 - fx) * fy, t = fx * fy;
      d[o] = s[i] * p + s[i + 4] * q + s[j] * r + s[j + 4] * t;
      d[o + 1] = s[i + 1] * p + s[i + 5] * q + s[j + 1] * r + s[j + 5] * t;
      d[o + 2] = s[i + 2] * p + s[i + 6] * q + s[j + 2] * r + s[j + 6] * t;
      d[o + 3] = 255;
    }
  }
}

/** Góc mặc định khi máy không nhận ra mép: lùi vào một chút để người dùng kéo. */
export const GOC_MAC_DINH = [
  { x: 0.06, y: 0.05 },
  { x: 0.94, y: 0.05 },
  { x: 0.94, y: 0.95 },
  { x: 0.06, y: 0.95 },
];

export function xoay90(c) {
  const ra = taoCanvas(c.height, c.width);
  const g = net(ra);
  g.translate(c.height, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(c, 0, 0);
  return ra;
}

/**
 * Ảnh chụp giấy còn dính nền (mặt bàn): cắt và nắn phẳng tờ giấy.
 * Không chắc thì trả lại ảnh cũ, vì cắt nhầm tệ hơn để nguyên.
 */
export function catGiay(c) {
  const m = timMepTuNguon(c);
  if (!m || m.diem < 0.87) return c;
  const g = m.goc;
  let dt = 0;
  for (let i = 0; i < 4; i++) dt += g[i].x * g[(i + 1) % 4].y - g[(i + 1) % 4].x * g[i].y;
  dt = Math.abs(dt) / 2;
  return dt > 0.3 && dt < 0.97 ? nanPhang(c, g) : c;
}
