// Làm phẳng trang bị cong (sách mở, giấy vồng) dựa vào các dòng chữ:
// tìm từng dòng, rồi tìm độ dời dọc d(x, y) sao cho mọi dòng thành thẳng ngang.
import { khuBong, mo, tachMuc, timKe } from './anh.js';

const KX = 17; // số hàm B-spline theo chiều ngang (14 khoảng, đủ mịn cho chỗ dốc sát gáy)
const KY = 3; // 1, t, t² theo chiều dọc
const K = KX * KY;

/** Các mảng mực liền nhau. */
export function mangLien(muc, w, h) {
  const nhan = new Int32Array(w * h);
  const chong = new Int32Array(w * h);
  const ra = [];
  for (let s = 0; s < muc.length; s++) {
    if (!muc[s] || nhan[s]) continue;
    const m = { x0: w, x1: 0, y0: h, y1: 0, n: 0, ma: ra.length + 1 };
    ra.push(m);
    let c = 0;
    chong[c++] = s;
    nhan[s] = ra.length;
    while (c) {
      const i = chong[--c];
      const x = i % w;
      const y = (i / w) | 0;
      m.n++;
      if (x < m.x0) m.x0 = x;
      if (x > m.x1) m.x1 = x;
      if (y < m.y0) m.y0 = y;
      if (y > m.y1) m.y1 = y;
      for (let Y = Math.max(0, y - 1); Y <= Math.min(h - 1, y + 1); Y++)
        for (let X = Math.max(0, x - 1); X <= Math.min(w - 1, x + 1); X++) {
          const j = Y * w + X;
          if (muc[j] && !nhan[j]) (nhan[j] = ra.length), (chong[c++] = j);
        }
    }
  }
  ra.nhan = nhan; // điểm thuộc mảng nào, đếm từ 1
  return ra;
}

/**
 * Tìm các dòng chữ trên ảnh xám (bề ngang chừng 1000 điểm).
 * @returns {{dong: {x:number,y:number}[][], cao: number}} điểm chân chữ của từng dòng; cao: chiều cao chữ thường gặp
 */
export function timDongChu(xam, w, h) {
  const sach = khuBong(new Uint8Array(mo(xam, w, h, 1)), w, h);
  const muc = tachMuc(sach, w, h, 13, 20);
  const { mat } = timKe(muc, w, h);
  for (let i = 0; i < muc.length; i++) if (mat[i]) muc[i] = 0;
  const mang = mangLien(muc, w, h);
  const m = mang.filter((e) => e.y1 - e.y0 >= 5 && e.n >= 12 && e.y1 - e.y0 < 70);
  if (m.length < 40) return { dong: [], cao: 0 };
  const caos = m.map((e) => e.y1 - e.y0 + 1).sort((a, b) => a - b);
  const cao = caos[Math.floor(caos.length * 0.5)];
  const chu = m.filter((e) => e.y1 - e.y0 + 1 >= 0.6 * cao && e.y1 - e.y0 + 1 <= 2.3 * cao && e.x1 - e.x0 < 14 * cao).sort((a, b) => a.x0 - b.x0);
  // Nối mỗi chữ với chữ kề bên phải, chỉ nhận khi cả hai chọn nhau.
  const phai = new Int32Array(chu.length).fill(-1);
  const trai = new Int32Array(chu.length).fill(-1);
  const giaP = new Float32Array(chu.length).fill(1e9);
  const giaT = new Float32Array(chu.length).fill(1e9);
  let dau = 0;
  const rongMax = Math.max(...chu.map((e) => e.x1 - e.x0), 0);
  for (let j = 0; j < chu.length; j++) {
    const b = chu[j];
    while (chu[dau].x0 < b.x0 - rongMax - 3 * cao) dau++;
    for (let i = dau; i < j; i++) {
      const a = chu[i];
      const dx = b.x0 - a.x1;
      if (dx > 2.6 * cao || dx < -0.6 * cao || b.x1 <= a.x1) continue;
      const chung = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (chung < 0.35 * Math.min(a.y1 - a.y0, b.y1 - b.y0)) continue;
      const g = Math.max(0, dx) + 1.6 * Math.min(Math.abs(a.y1 - b.y1), Math.abs(a.y0 - b.y0)) + 0.4 * Math.abs(a.y1 + a.y0 - b.y1 - b.y0);
      if (g < giaP[i]) (giaP[i] = g), (phai[i] = j);
      if (g < giaT[j]) (giaT[j] = g), (trai[j] = i);
    }
  }
  const doan = [];
  for (let i = 0; i < chu.length; i++) {
    if (trai[i] >= 0 && phai[trai[i]] === i) continue;
    const d = [];
    for (let j = i; j >= 0; j = phai[j] >= 0 && trai[phai[j]] === j ? phai[j] : -1) d.push(chu[j]);
    doan.push(d);
  }
  // Chữ dính nhau thành khối dài (hay gặp chỗ giấy dốc sát gáy): lấy chân chữ ở từng khúc chứ không lấy một điểm cho cả khối.
  const chanChu = (e) => {
    const so = Math.round((e.x1 - e.x0 + 1) / (0.9 * cao));
    if (so < 2) return [{ x: (e.x0 + e.x1) / 2, y: e.y1 }];
    const ra = [];
    for (let i = 0; i < so; i++) {
      const [a, b] = [e.x0 + Math.round((i * (e.x1 - e.x0 + 1)) / so), e.x0 + Math.round(((i + 1) * (e.x1 - e.x0 + 1)) / so)];
      let y = e.y1;
      tim: for (; y > e.y0; y--) for (let x = a; x < b; x++) if (mang.nhan[y * w + x] === e.ma) break tim;
      ra.push({ x: (a + b - 1) / 2, y });
    }
    return ra;
  };
  // Dòng hay đứt ở dấu phẩy, dấu ngoặc: nối đuôi đoạn này với đầu đoạn kia nếu chân chữ thẳng hàng.
  const chan = (ds) => ds.map((e) => e.y1).sort((x, y) => x - y)[(ds.length - 1) >> 1];
  doan.sort((x, y) => x[0].x0 - y[0].x0);
  const dong = [];
  const dung = new Set();
  for (const d of doan) {
    if (dung.has(d)) continue;
    let l = d;
    for (;;) {
      const cuoi = l.slice(-4);
      const e = l[l.length - 1];
      const yc = chan(cuoi);
      let tot = null;
      let gia = 0.5 * cao;
      for (const k of doan) {
        if (k === d || dung.has(k)) continue;
        const dx = k[0].x0 - e.x1;
        if (dx < -0.8 * cao || dx > 4 * cao || k[k.length - 1].x1 <= e.x1) continue;
        const g = Math.abs(chan(k.slice(0, 4)) - yc) + 0.04 * Math.max(0, dx);
        if (g < gia) (gia = g), (tot = k);
      }
      if (!tot) break;
      dung.add(tot);
      l = l.concat(tot);
    }
    dung.add(d);
    if (l.length < 5 || l[l.length - 1].x1 - l[0].x0 < 9 * cao) continue;
    dong.push(l.flatMap(chanChu));
  }
  return { dong, cao };
}

/** Giá trị 4 hàm B-spline bậc ba khác 0 tại x (0..1). */
function spline(x, ra) {
  const n = KX - 3;
  const s = Math.max(0, Math.min(n - 1e-6, x * n));
  const k = s | 0;
  const t = s - k;
  const u = 1 - t;
  ra[0] = (u * u * u) / 6;
  ra[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  ra[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
  ra[3] = (t * t * t) / 6;
  return k;
}
/**
 * Tìm độ dời d(x, y) để các dòng thành thẳng. Toạ độ 0..1 theo bề ngang và chiều cao trang.
 * @returns {{d: (x:number,y:number)=>number, lech: number} | null} null khi trang đã phẳng hoặc không đủ dòng để tin
 */
export function timDoCong({ dong, cao }, w, h) {
  const tong = dong.reduce((s, d) => s + (d[d.length - 1].x - d[0].x), 0);
  if (dong.length < 4 || tong < 1.2 * w) return null;
  // Trang ít chữ thì ít căn cứ: giữ đường cong trơn hơn, đừng uốn theo từng chữ.
  const it = Math.max(1, Math.min(250, ((9 * w) / tong) ** 5));
  const q = [0, 0, 0, 0];
  const cot = dong.map((d) =>
    d.map((p) => {
      const x = p.x / w;
      const y = p.y / h;
      const k = spline(x, q);
      const t = 2 * y - 1;
      return { x, y, k, b: [...q], ty: [1, t, t * t], g: 1 };
    }),
  );
  let c = new Float64Array(K);
  const gt = (p) => {
    let v = 0;
    for (let j = 0; j < KY; j++) for (let i = 0; i < 4; i++) v += c[j * KX + p.k + i] * p.b[i] * p.ty[j];
    return v;
  };
  const s0 = (0.13 * cao) / h;
  const hang = new Float64Array(K);
  for (let lan = 0; lan < 10; lan++) {
    const nguong = s0 * Math.max(1, 12 * 0.6 ** lan); // siết dần, để đầu dòng cong nhiều không bị coi là nhiễu
    const A = Array.from({ length: K }, () => new Float64Array(K));
    const B = new Float64Array(K);
    let soDiem = 0;
    for (const d of cot) {
      let g = 0;
      let my = 0;
      const mb = new Float64Array(K);
      for (const p of d) {
        g += p.g;
        my += p.g * p.y;
        for (let j = 0; j < KY; j++) for (let i = 0; i < 4; i++) mb[j * KX + p.k + i] += p.g * p.b[i] * p.ty[j];
      }
      if (g < 3) continue;
      my /= g;
      for (let i = 0; i < K; i++) mb[i] /= g;
      for (const p of d) {
        if (p.g < 0.02) continue;
        for (let i = 0; i < K; i++) hang[i] = -mb[i];
        for (let j = 0; j < KY; j++) for (let i = 0; i < 4; i++) hang[j * KX + p.k + i] += p.b[i] * p.ty[j];
        const y = my - p.y;
        for (let i = 0; i < K; i++) {
          const v = p.g * hang[i];
          if (!v) continue;
          B[i] += v * y;
          for (let j = 0; j < K; j++) A[i][j] += v * hang[j];
        }
      }
      soDiem += g;
    }
    // Giữ cho đường cong trơn, và phần thay đổi theo chiều dọc vừa phải.
    for (let j = 0; j < KY; j++) {
      const muot = soDiem * it * [4e-6, 5e-5, 8e-4][j];
      for (let i = 1; i < KX - 1; i++)
        for (const [a, x] of [[-1, 1], [0, -2], [1, 1]]) for (const [b, y] of [[-1, 1], [0, -2], [1, 1]]) A[j * KX + i + a][j * KX + i + b] += muot * x * y;
      for (let i = 0; i < KX; i++) A[j * KX + i][j * KX + i] += soDiem * [1e-7, 2e-6, 2e-4][j];
    }
    c = giai(A, B);
    for (const d of cot) {
      const v = d.map((p) => p.y + gt(p));
      let [g, m] = [0, 0];
      d.forEach((p, i) => ((g += p.g), (m += p.g * v[i])));
      m /= g || 1;
      if (lan === 0) m = [...v].sort((a, b) => a - b)[v.length >> 1];
      d.forEach((p, i) => (p.g = 1 / (1 + ((v[i] - m) / nguong) ** 2)));
    }
  }
  const p = { b: q, ty: [1, 0, 0], k: 0 };
  const tho = (x, y) => {
    // ngoài vùng 0..1 thì kéo thẳng, không để đường cong vọt đi
    p.k = spline(x, q);
    p.ty[1] = 2 * Math.max(-0.1, Math.min(1.1, y)) - 1;
    p.ty[2] = p.ty[1] ** 2;
    return gt(p);
  };
  const d = (x, y) => tho(x, y) - (tho(0, y) + tho(1, y)) / 2;
  // Đo lại: nắn có đáng không, và nắn xong các dòng có thẳng không
  const giua = (r) => (r.sort((a, b) => a - b)[r.length >> 1] * h) / cao;
  const con = [];
  const doi = [];
  for (const l of cot) {
    const e = l.map((p) => d(p.x, p.y));
    const v = l.map((p, i) => p.y + e[i]);
    const m = [...v].sort((a, b) => a - b)[v.length >> 1];
    const n = e.reduce((a, b) => a + b, 0) / e.length;
    l.forEach((p, i) => (con.push(Math.abs(v[i] - m)), doi.push(Math.abs(e[i] - n))));
  }
  const thang = giua(con);
  giua(doi);
  const lech = (doi[Math.floor(doi.length * 0.9)] * h) / cao;
  return lech > 0.1 && thang < 0.13 ? { d, lech } : null;
}
function giai(A, b) {
  const n = b.length;
  const x = Float64Array.from(b);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [x[i], x[p]] = [x[p], x[i]];
    if (Math.abs(A[i][i]) < 1e-14) continue;
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      if (!f) continue;
      for (let k = i; k < n; k++) A[r][k] -= f * A[i][k];
      x[r] -= f * x[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) x[i] -= A[i][k] * x[k];
    x[i] = Math.abs(A[i][i]) < 1e-14 ? 0 : x[i] / A[i][i];
  }
  return x;
}

/**
 * Chữ gần gáy bị ép hẹp vì giấy dốc đứng. Suy độ cao mặt giấy từ độ giãn dọc rồi trải ra theo chiều dài thật.
 * @param {number} xa khoảng cách máy ảnh, tính theo chiều cao trang
 * @param {number} tiLe rộng/cao của trang
 * @returns {{nguoc: (s:number)=>number, dai: number}} nguoc: vị trí trên trang phẳng -> vị trí trên ảnh; dai: trang dài thêm bao nhiêu lần
 */
export function traiNgang(d, xa, tiLe) {
  const N = 100;
  const g = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) g[i] = Math.max(0.6, Math.min(1.3, 1 + d(i / N, 0.92) / 0.84 - d(i / N, 0.08) / 0.84));
  const s = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const dz = (xa * (g[i - 1] - g[i])) / tiLe;
    const dx = ((i / N - 0.5) * g[i] - ((i - 1) / N - 0.5) * g[i - 1]);
    s[i] = s[i - 1] + Math.min(2.2 / N, Math.max(0.5 / N, Math.hypot(dx, dz)));
  }
  const dai = s[N];
  return {
    dai,
    xuoi: (x) => {
      const i = Math.max(0, Math.min(N - 1, Math.floor(x * N)));
      return (s[i] + (x * N - i) * (s[i + 1] - s[i])) / dai;
    },
    nguoc: (v) => {
      const t = v * dai;
      let [a, b] = [0, N];
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (s[m] <= t) a = m;
        else b = m;
      }
      return (a + (t - s[a]) / (s[b] - s[a] || 1)) / N;
    },
  };
}

/**
 * Lề trái và lề phải của khối chữ phải thẳng đứng. Tìm đường thẳng đi qua nhiều đầu dòng (cuối dòng) nhất,
 * suy ra trang còn xiên bao nhiêu ở mỗi bên.
 * @param {{x:number,y:number}[][]} dong điểm chữ của từng dòng, toạ độ 0..1 trên trang đã phẳng
 * @param {number} cao cỡ chữ theo bề ngang trang
 * @returns {((x:number,y:number)=>number) | null} cho vị trí trên trang đã sửa lề, trả về vị trí ngang trước khi sửa
 */
export function timLeXien(dong, cao) {
  const canh = (ds, dau) => {
    if (ds.length < 6) return null;
    let tot = null;
    for (let i = 0; i < ds.length; i++)
      for (let j = i + 1; j < ds.length; j++) {
        const [p, q] = [ds[i], ds[j]];
        if (Math.abs(q.y - p.y) < 0.12) continue;
        const b = (q.x - p.x) / (q.y - p.y);
        if (Math.abs(b) > 0.3) continue;
        const gan = ds.filter((e) => Math.abs(e.x - p.x - b * (e.y - p.y)) < 0.75 * cao);
        // Bằng phiếu thì lấy đường nằm ngoài hơn: đầu đoạn thụt vào không phải là lề.
        const diem = gan.length + 0.5 * (dau * (0.5 - (p.x + b * (0.5 - p.y)))) - 0.6 * Math.abs(b);
        if (!tot || diem > tot.diem) tot = { diem, gan };
      }
    if (!tot) return null;
    const g = tot.gan;
    const ys = g.map((e) => e.y);
    if (g.length < Math.max(5, 0.22 * ds.length) || Math.max(...ys) - Math.min(...ys) < 0.3) return null;
    const [mx, my] = [g.reduce((s, e) => s + e.x, 0) / g.length, ys.reduce((s, y) => s + y, 0) / g.length];
    const b = g.reduce((s, e) => s + (e.x - mx) * (e.y - my), 0) / g.reduce((s, e) => s + (e.y - my) ** 2, 0);
    // Lề thật thì hầu như không dòng nào thò ra ngoài.
    if (ds.filter((e) => dau * (mx + b * (e.y - my) - e.x) > 1.2 * cao).length > 0.12 * ds.length) return null;
    return { x: mx + b * (0.5 - my), b };
  };
  const dai = dong.filter((l) => l[l.length - 1].x - l[0].x > 0.2);
  const T = canh(dai.map((l) => l[0]), 1);
  const P = canh(dai.map((l) => l[l.length - 1]), -1);
  if (!T && !P) return null;
  const [bt, bp] = [T?.b ?? 0, P?.b ?? 0];
  if (Math.max(Math.abs(bt), Math.abs(bp)) < 0.004) return null;
  const [xt, xp] = [T?.x ?? 0.05, P?.x ?? 0.95];
  if (xp - xt < 0.25) return null;
  return (x, y) => x + (bt + (bp - bt) * Math.max(-0.3, Math.min(1.3, (x - xt) / (xp - xt)))) * (y - 0.5);
}
