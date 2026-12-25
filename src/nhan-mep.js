// Nhận bốn mép tờ giấy trong ảnh chụp.
import { mo, net, taoCanvas } from './anh.js';
import { timGay } from './gay-sach.js';
import { chieu, maTran } from './hinh-hoc.js';
import { nghiengChu } from './nghieng.js';

/** Cạnh dài của ảnh thu nhỏ dùng để dò mép. */
export const CO_DO = 320;

const CO_GAY = 0.45;

/**
 * Dò trang giấy cần scan trên ảnh xám nhỏ (cạnh dài khoảng 320 điểm).
 * Gặp sách mở hai trang thì chỉ lấy trang nằm giữa khung hình.
 * @returns {{goc: {x:number,y:number}[], diem: number} | null}
 *   goc theo thứ tự trên trái, trên phải, dưới phải, dưới trái, toạ độ 0..1; diem 0..1 là độ chắc chắn
 */
export function timMep(xam, w, h) {
  // Chữ nghiêng nhiều thì tìm gáy trong khung xoay theo chữ, vì gáy cũng nghiêng theo.
  const ng = nghiengChu(xam, w, h);
  const g = ng.ro > 4 && Math.abs(ng.do) > 5 ? (ng.do * Math.PI) / 180 : 0;
  const [c, s] = [Math.cos(g), Math.sin(g)];
  const khung = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const [x, y] = [(a * (w - 1)) / 2, (b * (h - 1)) / 2];
    return { x: w / 2 + x * c - y * s, y: h / 2 + x * s + y * c };
  });
  const xet = (p, tc) => {
    const g = timGay(xam, w, h, p, tc);
    if (g.ro < CO_GAY) return null;
    const m = maTran(p);
    const lay = (dx) => [chieu(m, g.tren + dx, 0), chieu(m, g.duoi + dx, 1)];
    const [a, b] = lay(0);
    const x = a.x + ((b.x - a.x) * (h / 2 - a.y)) / (b.y - a.y);
    const phai = x < w / 2; // trang cần lấy nằm bên phải gáy
    const [c, d] = lay(phai ? g.sangPhai : g.sangTrai);
    // pháp tuyến chỉ vào trong trang
    const L = Math.hypot(d.x - c.x, d.y - c.y) * (phai ? 1 : -1);
    const [A, B] = [(d.y - c.y) / L, (c.x - d.x) / L];
    return { phai, a: A, b: B, r: A * c.x + B * c.y, gay: 1 };
  };
  const doc = (m) => m.goc.map((p) => ({ x: p.x * w, y: p.y * h }));
  const vach = []; // các đường ngăn trang này với trang bên
  let m = doMep(xam, w, h, vach);
  const them = (v) => {
    if (!v || vach.some((k) => k.phai === v.phai)) return false;
    if (m) {
      // Vạch nằm sát mép đã tìm thì chỉ là bóng ở mép giấy: không cần cắt thêm.
      const q = doc(m);
      const [t, d] = v.phai ? [q[0], q[3]] : [q[1], q[2]];
      if (Math.abs(v.a * t.x + v.b * t.y - v.r) + Math.abs(v.a * d.x + v.b * d.y - v.r) < 0.07 * w) return false;
    }
    const moi = doMep(xam, w, h, [...vach, v]);
    if (!moi) return false;
    vach.push(v);
    m = moi;
    return true;
  };
  them(xet(khung)) || (m && them(xet(doc(m))));
  // Không có vệt tối: hai trang có thể chỉ khác nhau về độ sáng. Có thể còn ở cả hai bên.
  for (let lan = 0; lan < 2 && m && vach.length < 2; lan++) {
    const q = doc(m);
    const trong = (x, y) => q.every((a, k) => (q[(k + 1) % 4].x - a.x) * (y - a.y) - (q[(k + 1) % 4].y - a.y) * (x - a.x) > 0);
    if (!them(xet(khung, { bac: true, trong }))) break;
  }
  if (m) m.gay = vach.length > 0;
  return m;
}

function doMep(xam, w, h, vach) {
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

  for (const v of vach) phia[v.phai ? 0 : 2] = [v];
  const ngoaiGay = (x, y) => vach.some((v) => v.a * x + v.b * y < v.r - 1); // nằm bên trang kia

  const giao = (p, q) => {
    const d = p.a * q.b - q.a * p.b;
    if (Math.abs(d) < 0.3) return null;
    return { x: (p.r * q.b - q.r * p.b) / d, y: (p.a * q.r - q.a * p.r) / d };
  };
  // Tỉ lệ cạnh có biên thật nằm bên dưới, đúng hướng.
  const nho = new Map();
  const bam = (p, q, k, khoa) => {
    if (k.gay) return 0.9;
    if (k.khung) return 0.32;
    const s = `${khoa}:${p.x | 0},${p.y | 0},${q.x | 0},${q.y | 0}`;
    if (nho.has(s)) return nho.get(s);
    const L = Math.hypot(q.x - p.x, q.y - p.y);
    let co = 0;
    let lech = 0; // trong giấy sáng hơn bên ngoài bao nhiêu; đường kẻ in trên giấy thì hai bên như nhau
    let dem = 0;
    const N = Math.max(12, (L / 3) | 0);
    for (let j = 0; j < N; j++) {
      const f = 0.03 + (0.94 * j) / (N - 1);
      const x = p.x + (q.x - p.x) * f;
      const y = p.y + (q.y - p.y) * f;
      const [tx, ty, nx, ny] = [Math.round(x + k.a * 6), Math.round(y + k.b * 6), Math.round(x - k.a * 6), Math.round(y - k.b * 6)];
      if (tx >= 0 && ty >= 0 && tx < w && ty < h && nx >= 0 && ny >= 0 && nx < w && ny < h) {
        const [a, b] = [m[ty * w + tx], m[ny * w + nx]];
        lech += Math.max(-0.15, Math.min(0.15, (a - b) / Math.max(20, a, b)));
        dem++;
      }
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
    const v = (co / N) * (dem ? 0.55 + 0.45 * Math.max(0, Math.min(1, lech / dem / 0.06)) : 1);
    nho.set(s, v);
    return v;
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
  const dam = bien.filter((i) => lon[i] > 0.45 * manh && !ngoaiGay(i % w, (i / w) | 0));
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
