// Soát dấu tiếng Việt. Máy hay nhầm hỏi/sắc (kiểm → kiếm) mà vẫn tưởng mình đọc đúng,
// nên ngoài độ chắc chắn của máy còn tra từ ghép: "kiếm tra" không có, "kiểm tra" có.
import { taiTep } from './tai-nguyen.js';

let tuDien;
export async function napTuDien() {
  tuDien ??= (async () => {
    const [b] = await taiTep(['tu-dien']);
    return dungTuDien(JSON.parse(await b.text()));
  })().catch((e) => {
    tuDien = undefined;
    throw e;
  });
  return tuDien;
}

/** "hoà" và "hòa", "thuý" và "thúy" là một: đưa về kiểu bỏ dấu ở chữ trước. */
export const chuanThanh = (s) => s.normalize('NFD').replace(/(^|[^q])([ou])([aey])([\u0300\u0301\u0303\u0309\u0323])$/u, (m, a, b, c, d) => (b + c === 'oa' || b + c === 'oe' || b + c === 'uy' ? a + b + d + c : m)).normalize('NFC');

/** @param {{am: string, cap: string}} d */
export function dungTuDien(d) {
  const am = new Map();
  for (const x of d.am.split(' ')) {
    const i = x.lastIndexOf(':');
    const a = chuanThanh(x.slice(0, i));
    am.set(a, (am.get(a) || 0) + +x.slice(i + 1));
  }
  const khung = new Map();
  for (const a of am.keys()) {
    const k = boDau(a);
    if (!khung.has(k)) khung.set(k, []);
    khung.get(k).push(a);
  }
  return { am, khung, cap: new Set(d.cap.split('|').map((x) => x.split(' ').map(chuanThanh).join(' '))) };
}

export const boDau = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const THANH = /[\u0300\u0301\u0303\u0309\u0323]/g;
const boThanh = (s) => s.normalize('NFD').replace(THANH, '').normalize('NFC');
const thanh = (s) => (s.normalize('NFD').match(THANH) || [''])[0];

/** Có phải một âm tiết tiếng Việt có thật không. */
export const laAmTiet = (td, s) => td.am.has(chuanThanh(s.toLowerCase()));

/** Tách dấu câu hai đầu: "tra," -> ["", "tra", ","] */
export function tachLoi(t) {
  const m = t.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su);
  return [m[1], m[2], m[3]];
}
/** Giữ kiểu viết hoa của từ cũ. */
export function theoHoa(cu, moi) {
  if (cu.length > 1 && cu === cu.toUpperCase() && cu !== cu.toLowerCase()) return moi.toUpperCase();
  if (cu[0] && cu[0] !== cu[0].toLowerCase()) return moi[0].toUpperCase() + moi.slice(1);
  return moi;
}

/** Hai âm tiết dễ bị máy đọc lẫn: cùng mặt chữ, khác thanh hoặc khác râu/mũ một chỗ. */
function deLan(a, b) {
  if (boThanh(a) === boThanh(b)) {
    const [x, y] = [thanh(a), thanh(b)];
    const nho = '\u0301\u0309\u0303\u0300'; // các dấu nằm trên, nét nhỏ, dễ lẫn nhau
    return x && y && nho.includes(x) && nho.includes(y) ? 3 : 2;
  }
  return thanh(a) === thanh(b) ? 1.5 : 1;
}

/**
 * Đánh dấu từ cần soát và gợi ý cách viết khác. Sửa thẳng trên danh sách.
 * @param {{t: string, tin: number, xuong?: boolean}[]} tu từ theo thứ tự đọc; tin là độ chắc chắn 0..100; xuong: hết đoạn sau từ này
 */
export function soatDau(tu, td, nguong = 72) {
  const loi = tu.map((x) => {
    const [a, b, c] = tachLoi(x.t);
    return { a, b: chuanThanh(b.toLowerCase()), c, chu: /^\p{L}+$/u.test(b) };
  });
  const noi = (i) => i > 0 && i < tu.length && loi[i - 1].chu && loi[i].chu && !loi[i - 1].c && !loi[i].a && !tu[i - 1].xuong;
  const coCap = (a, b) => td.cap.has(a + ' ' + b);
  tu.forEach((x, i) => {
    const w = loi[i];
    x.nghi = false;
    x.goiY = [];
    if (!w.b) {
      // cụm chỉ toàn ký hiệu mà máy không chắc: thường là vết bẩn
      x.nghi = x.tin < nguong && !/^[-–—+*•.…,:;/()"“”']+$/.test(x.t);
      return;
    }
    const truoc = noi(i) ? loi[i - 1].b : null;
    const sau = noi(i + 1) ? loi[i + 1].b : null;
    if (!w.chu) {
      x.nghi = x.tin < nguong;
      return;
    }
    const khop = (v) => (truoc !== null && coCap(truoc, v) ? 1 : 0) + (sau !== null && coCap(v, sau) ? 1 : 0);
    const coThat = td.am.has(w.b);
    const san = khop(w.b);
    const khac = (td.khung.get(boDau(w.b)) || [])
      .filter((v) => v !== w.b)
      .map((v) => ({ v, k: khop(v), l: deLan(w.b, v), n: td.am.get(v) }))
      .map((e) => ({ ...e, d: e.k * 10 + e.l * 1.2 + Math.log2(1 + e.n) * 0.5 }))
      .sort((a, b) => b.d - a.d);
    const cungNghia = san === 0 && khac.some((e) => e.k > 0 && e.l >= 3);
    const viet = /[^\u0000-\u007f]/.test(w.b);
    const la = !coThat && viet; // có dấu tiếng Việt mà không thành âm tiết thật
    x.nghi = x.tin < nguong || cungNghia || la;
    if (x.nghi) {
      const ds = khac.filter((e) => e.k > 0 || coThat || e.l >= 1.5).slice(0, 3);
      x.goiY = ds.map((e) => w.a + theoHoa(tachLoi(x.t)[1], e.v) + w.c);
      x.ganNhu = cungNghia || la; // gợi ý đầu gần như chắc đúng
    }
  });
  return tu;
}

/**
 * Sách in xưa vẽ dấu hỏi trên â, ê, ô trông y như dấu huyền ("đặc điềm", "tồng quát"). Trang nào có vài chỗ
 * như vậy, tức chữ với dấu hỏi mới ghép được thành từ, thì sửa cả trang. Sửa thẳng trên danh sách.
 * @returns {number} số chữ đã sửa
 */
export function suaKieuCu(tu, td) {
  const doi = (t) => t.normalize('NFD').replace(/([âêôÂÊÔ]|[aeoAEO]\u0302)\u0300/gu, '$1\u0309').normalize('NFC');
  const loi = tu.map((x) => chuanThanh(tachLoi(x.t)[1].toLowerCase()));
  const lien = (i) => i > 0 && i < tu.length && !tu[i - 1].xuong && !tachLoi(tu[i - 1].t)[2] && !tachLoi(tu[i].t)[0];
  const khop = (i, v) => (lien(i) && (td.cap.has(loi[i - 1] + ' ' + v) || td.cap.has(chuanThanh(doi(loi[i - 1])) + ' ' + v))) || (lien(i + 1) && (td.cap.has(v + ' ' + loi[i + 1]) || td.cap.has(v + ' ' + chuanThanh(doi(loi[i + 1])))));
  const ds = [];
  tu.forEach((x, i) => {
    const moi = doi(x.t);
    if (moi === x.t) return;
    const v = chuanThanh(tachLoi(moi)[1].toLowerCase());
    if (!td.am.has(v)) return;
    if (!khop(i, loi[i]) && (khop(i, v) || !td.am.has(loi[i]))) ds.push([x, moi]);
  });
  if (ds.length < 2) return 0;
  for (const [x, moi] of ds) Object.assign(x, { goc: x.goc || x.t, t: moi, nghi: false, goiY: [], tuSua: true });
  return ds.length;
}
