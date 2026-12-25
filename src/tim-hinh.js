// Tìm hình vẽ, tranh ảnh trên trang đã phẳng, để cắt ra ghép vào Word và để máy khỏi đọc hình thành chữ.
import { timBang } from './dung-trang.js';
import { khuBong, sangXam, tachMuc, timKe } from './anh.js';
import { mangLien } from './lam-phang.js';
import { phanVung, xetGiay } from './lam-sach.js';

/**
 * @param {Uint8ClampedArray} d RGBA
 * @returns {{x0:number,y0:number,x1:number,y1:number,net:boolean}[]} khung hình theo điểm ảnh; net: hình vẽ nét (không phải ảnh chụp)
 */
export function timHinh(d, w, h) {
  const ra = [...vungAnh(d, w, h).map((t) => ({ x0: t.x0 * w, y0: t.y0 * h, x1: t.x1 * w, y1: t.y1 * h, net: false })), ...hinhNet(d, w, h, 2)];
  return gopChong(ra, 0).filter((e) => e.x1 - e.x0 > 0.03 * w && e.y1 - e.y0 > 0.02 * w);
}

const chong = (a, b, le) => a.x0 < b.x1 + le && b.x0 < a.x1 + le && a.y0 < b.y1 + le && b.y0 < a.y1 + le;
function gopChong(ds, le) {
  const ra = [];
  for (let t of ds) {
    for (let i = ra.length - 1; i >= 0; i--)
      if (chong(t, ra[i], le)) {
        const k = ra.splice(i, 1)[0];
        t = { ...t, x0: Math.min(t.x0, k.x0), y0: Math.min(t.y0, k.y0), x1: Math.max(t.x1, k.x1), y1: Math.max(t.y1, k.y1), net: t.net && k.net };
        i = ra.length;
      }
    ra.push(t);
  }
  return ra;
}

/** Ảnh chụp, tranh màu: vùng có tông, không trắng như giấy. Mảng màu phẳng (ô bảng tô nền) không tính. */
function vungAnh(d, w, h) {
  const g = xetGiay(d, w, h);
  // Trang đã sạch thì giấy trắng đều: ô nào kém trắng là tranh, dù màu chuyển rất êm.
  let [n, trang] = [0, 0];
  for (let i = 0; i < g.giay.length; i++) if (g.giay[i]) n++, (trang += g.sang[i] > 0.96 * g.moc);
  if (trang > 0.6 * n) for (let i = 0; i < g.giay.length; i++) if (g.sang[i] < 0.92 * g.moc) g.giay[i] = 0;
  // Chỗ sáng trong ảnh trông như giấy nên một ảnh hay bị tách thành vài mảnh: gộp các mảnh sát nhau.
  return gopChong(phanVung(g).tranh.filter((t) => t.kin >= 0.25), 0.02).filter((t) => {
    let [n, s, s2] = [0, 0, 0];
    for (let b = Math.round(t.y0 * g.B) + 1; b < t.y1 * g.B - 1; b++)
      for (let a = Math.round(t.x0 * g.A) + 1; a < t.x1 * g.A - 1; a++) {
        const v = g.sang[b * g.A + a];
        n++;
        s += v;
        s2 += v * v;
      }
    if (!n) return false;
    const tb = s / n;
    return Math.sqrt(Math.max(0, s2 / n - tb * tb)) > 0.1 * tb;
  });
}

/** Hình vẽ nét: mảng mực to hơn hẳn cỡ chữ mà không phải đường kẻ, không phải chữ to của tiêu đề. */
function hinhNet(d0, w0, h0, k) {
  const [w, h] = [Math.floor(w0 / k), Math.floor(h0 / k)];
  const d = new Uint8Array(w * h);
  const x0 = sangXam(d0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) v += x0[(y * k + b) * w0 + x * k + a];
      d[y * w + x] = v / (k * k);
    }
  const muc = tachMuc(khuBong(d, w, h), w, h, 12, 26);
  // Bỏ gạch ngang (gạch chân, kẻ dòng) và cả vùng bảng. Nét đứng ngoài bảng thì giữ: có thể là nét của hình.
  const ke = timKe(muc, w, h);
  const bang = timBang({ rong: w, cao: h, chu: [], ngang: ke.ngang, doc: ke.doc });
  const xoa = (x0, y0, x1, y1) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, y1); y++) muc.fill(0, y * w + Math.max(0, Math.floor(x0)), y * w + Math.min(w, Math.ceil(x1)));
  };
  for (const b of bang) xoa(b.x0 - 4, b.y0 - 4, b.x1 + 4, b.y1 + 4);
  for (const k of ke.ngang) xoa(k.x0, k.y - k.day / 2 - 2, k.x1, k.y + k.day / 2 + 2);
  const m = mangLien(muc, w, h).filter((e) => e.n >= 8);
  const caos = m.filter((e) => e.y1 - e.y0 >= 5 && e.y1 - e.y0 < 60).map((e) => e.y1 - e.y0 + 1).sort((a, b) => a - b);
  if (caos.length < 20) return [];
  const cao = caos[caos.length >> 1];
  const [W, H] = [(e) => e.x1 - e.x0 + 1, (e) => e.y1 - e.y0 + 1];
  const to = m.filter((e) => {
    if (H(e) < 3 * cao && !(W(e) > 9 * cao && H(e) > 1.6 * cao)) return false;
    if (e.x0 < 0.012 * w || e.x1 > 0.988 * w || e.y0 < 0.008 * h || e.y1 > 0.992 * h) return false; // vệt mép giấy
    // Chữ to thì có vài chữ khác cao tương tự đứng cùng hàng.
    const cung = m.filter((k) => k !== e && H(k) > 0.6 * H(e) && H(k) < 1.6 * H(e) && Math.abs(k.y1 - e.y1) < 0.25 * H(e) && Math.min(Math.abs(k.x0 - e.x1), Math.abs(e.x0 - k.x1)) < 1.2 * H(e));
    return cung.length < 2 || H(e) > 7 * cao;
  });
  // Nét to gần nhau là một hình; chấm nhỏ nằm trong khung cũng thuộc hình.
  let hinh = gopChong(to.map((e) => ({ x0: e.x0, y0: e.y0, x1: e.x1 + 1, y1: e.y1 + 1, net: true })), 3.2 * cao);
  for (let lan = 0; lan < 3; lan++)
    for (const t of hinh)
      for (const e of m) {
        const trong = Math.min(e.x1, t.x1) - Math.max(e.x0, t.x0);
        const doc = Math.min(e.y1, t.y1) - Math.max(e.y0, t.y0);
        if (trong > 0.4 * W(e) && doc > 0.4 * H(e)) (t.x0 = Math.min(t.x0, e.x0)), (t.x1 = Math.max(t.x1, e.x1 + 1)), (t.y0 = Math.min(t.y0, e.y0)), (t.y1 = Math.max(t.y1, e.y1 + 1));
      }
  hinh = gopChong(hinh, 0).filter((t) => {
    if (t.x1 - t.x0 < 2.2 * cao || t.y1 - t.y0 < 2.2 * cao || t.x1 - t.x0 > 14 * (t.y1 - t.y0)) return false;
    // Khung chứa nhiều chữ đều hàng là chữ dính mực hoặc con dấu đè lên chữ: để yên.
    const chu = m.filter((e) => e.x0 >= t.x0 && e.x1 <= t.x1 && e.y0 >= t.y0 && e.y1 <= t.y1 && H(e) > 0.6 * cao && H(e) < 2 * cao && W(e) < 3 * cao).length;
    return chu < 0.02 * ((t.x1 - t.x0) * (t.y1 - t.y0)) / (cao * cao) * 6 + 6;
  });
  const le = 0.35 * cao;
  return hinh.map((t) => ({ x0: Math.max(0, (t.x0 - le) * k), y0: Math.max(0, (t.y0 - le) * k), x1: Math.min(w0, (t.x1 + le) * k), y1: Math.min(h0, (t.y1 + le) * k), net: true }));
}
