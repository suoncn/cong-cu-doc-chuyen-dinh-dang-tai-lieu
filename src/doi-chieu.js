// Đối chiếu hai lượt đọc của cùng một trang. Mỗi bộ dữ liệu sai ở chỗ khác nhau,
// nên chỗ nào hai bên khác nhau thì xét độ chắc chắn, từ điển và chữ đứng cạnh để chọn.
import { boDau, chuanThanh, tachLoi, theoHoa } from './soat-dau.js';

const loi = (t) => chuanThanh(tachLoi(t)[1].toLowerCase());
export const coThat = (td, s) => td.am.has(s) || /^[\d.,/]+$/.test(s);

/** Ghép từng từ của lượt chính với từ nằm đúng chỗ đó ở lượt phụ. */
export function ghepLuot(chinh, phu) {
  const dung = new Set();
  const cap = chinh.map((a) => {
    let tot = -1;
    let hon = 0.42;
    for (let j = 0; j < phu.length; j++) {
      const b = phu[j];
      if (dung.has(j) || b.x0 > a.x1 || b.x1 < a.x0 || b.y0 > a.y1 || b.y1 < a.y0) continue;
      const chung = (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
      const k = chung / Math.max((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0), 1);
      if (k > hon) (hon = k), (tot = j);
    }
    if (tot >= 0) dung.add(tot);
    return tot >= 0 ? phu[tot] : null;
  });
  return { cap, thua: phu.filter((_, j) => !dung.has(j)) };
}

/** Các âm tiết thật chỉ khác s một chữ cái (hay lẫn nhau khi nét in mờ). */
function ganGiong(td, s) {
  const LAN = ['nm', 'gq', 'bh', 'ce', 'eo', 'un', 'li', 'lt', 'it', 'co', 'rn', 'vy', 'gn', 'rt', 'ao', 'ij', 'kh', 'hn', 'gu', 'dđ'];
  const k = boDau(s);
  const ra = new Set();
  for (let i = 0; i < k.length; i++)
    for (const c of LAN) {
      const j = c.indexOf(k[i]);
      if (j < 0) continue;
      for (const v of td.khung.get(k.slice(0, i) + c[1 - j] + k.slice(i + 1)) || []) ra.add(v);
    }
  return [...ra];
}

/**
 * Chọn chữ cho cả trang. Sửa thẳng tu: t, tin; thêm khac (chữ của lượt kia khi còn phân vân).
 * @param {any[]} tu từ theo thứ tự đọc, có thể mang phu = {t, tin} là lượt đọc thứ hai, them = [{t, tin}] là các lượt đọc lại
 */
export function chonChu(tu, td) {
  const noi = (i) => i > 0 && !tu[i - 1].xuong && !tachLoi(tu[i - 1].t)[2] && !tachLoi(tu[i].t)[0];
  // Cụm hai chữ đọc rõ ở đâu đó trong trang làm chuẩn cho chỗ mờ
  const ro = tu.map((w) => w.tin >= 82 && (!w.phu || w.phu.t === w.t) && (w.them || []).every((e) => e.t === w.t));
  const capTrang = new Map();
  tu.forEach((w, i) => {
    if (!noi(i) || !ro[i] || !ro[i - 1]) return;
    const [a, b] = [loi(tu[i - 1].t), loi(w.t)];
    if (coThat(td, a) && coThat(td, b)) capTrang.set(a + ' ' + b, [a, b]);
  });
  const lech1 = (a, b) => {
    const [x, y] = [boDau(a), boDau(b)];
    if (x.length !== y.length || x.length < 2) return false;
    let n = 0;
    for (let i = 0; i < x.length; i++) n += x[i] !== y[i];
    return n <= 1;
  };
  const ung = tu.map((w, i) => {
    const ds = new Map();
    const them = (t, d) => ds.set(t, Math.max(ds.get(t) ?? -9, d));
    const doc = [w, w.phu, ...(w.them || [])].filter((e) => e?.t);
    for (const e of doc) {
      const s = loi(e.t);
      them(e.t, e.tin / 100 + (s && coThat(td, s) ? 0.5 : 0));
    }
    // nhiều lượt cùng ra một chữ thì đáng tin hơn
    for (const [t, d] of ds) ds.set(t, d + 0.35 * (doc.filter((e) => e.t === t).length - 1));
    // Cả hai lượt đều ra chữ không có thật: thử các âm tiết gần giống.
    const moc = Math.max(...doc.map((e) => e.tin)) / 100;
    if (!doc.some((e) => coThat(td, loi(e.t)))) {
      for (const e of doc) {
        if (!/^\p{L}{2,}$/u.test(tachLoi(e.t)[1])) continue;
        const [a, g, c] = tachLoi(e.t);
        for (const v of [...(td.khung.get(boDau(loi(e.t))) || []), ...ganGiong(td, loi(e.t))]) them(a + theoHoa(g, v) + c, moc * 0.6 + 0.16 + Math.min(0.12, Math.log2(1 + td.am.get(v)) * 0.02));
      }
    }
    if (!ro[i]) {
      const [tr, sa] = [noi(i) ? loi(tu[i - 1].t) : null, i + 1 < tu.length && noi(i + 1) ? loi(tu[i + 1].t) : null];
      const [a, g, c] = tachLoi(w.t);
      for (const [x, y] of capTrang.values())
        for (const [canh, v] of [[tr === x, y], [sa === y, x]]) if (canh && v !== loi(w.t) && lech1(v, loi(w.t))) them(a + theoHoa(g, v) + c, moc * 0.5 + 0.5);
    }
    return [...ds].map(([t, d]) => ({ t, d, s: loi(t) }));
  });
  // Đi từ đầu tới cuối, chọn chuỗi chữ có tổng điểm cao nhất
  const tong = [];
  const lui = [];
  ung.forEach((us, i) => {
    const tr = tong[i - 1];
    const lien = noi(i);
    lui[i] = [];
    tong[i] = us.map((u, k) => {
      let hon = 0;
      let tu = -1;
      if (tr)
        tr.forEach((d, j) => {
          const v = d + (lien && (td.cap.has(ung[i - 1][j].s + ' ' + u.s) || capTrang.has(ung[i - 1][j].s + ' ' + u.s)) ? 0.42 : 0);
          if (tu < 0 || v > hon) (hon = v), (tu = j);
        });
      lui[i][k] = tu;
      return hon + u.d;
    });
  });
  let k = tong.length ? tong[tong.length - 1].indexOf(Math.max(...tong[tong.length - 1])) : -1;
  for (let i = tu.length - 1; i >= 0; i--) {
    const w = tu[i];
    const chon = ung[i][k].t;
    const doc = [{ t: w.t, tin: w.tin }, w.phu, ...(w.them || [])].filter((e) => e?.t);
    const phieu = doc.filter((e) => e.t === chon);
    const nguon = phieu.length ? { tin: Math.max(...phieu.map((e) => e.tin)) } : null;
    if (phieu.length === doc.length && doc.length > 1) w.tin = Math.max(nguon.tin, 60) + 5 * (doc.length - 1);
    else if (doc.length > 1) {
      w.khac = [...new Set(doc.map((e) => e.t))].filter((t) => t !== chon);
      const kia = ung[i].filter((u) => u.t !== chon).sort((a, b) => b.d - a.d)[0];
      const cach = kia ? ung[i][k].d - kia.d : 1;
      // Hai lượt khác nhau mà bên kia cũng có lý: để người dùng nhìn lại.
      w.tin = nguon ? (cach > 0.45 && phieu.length > 1 ? Math.max(nguon.tin, 76) : cach > 0.45 ? Math.max(nguon.tin, 73) : Math.min(nguon.tin, 60)) : 55;
    } else if (!nguon) w.tin = 55;
    w.t = chon;
    k = lui[i][k];
  }
  tu.forEach((w) => (delete w.phu, delete w.them, delete w.ngo));
}
