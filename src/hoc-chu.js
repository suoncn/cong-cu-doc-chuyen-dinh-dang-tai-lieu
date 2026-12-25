// Tự học từ những chữ người dùng đã xác nhận hoặc sửa.
// Kho nhớ là một đối tượng thường (JSON), nơi dùng tự cất: { v: 1, tu: { khoá: { chữ đúng: [số lần, lúc gần nhất] } } }
// Khoá có ba loại: "=ocr" (mọi chỗ), "<trước ocr" và ">ocr sau" (đúng ngữ cảnh đó).
import { boDau, chuanThanh, laAmTiet, tachLoi, theoHoa } from './soat-dau.js';

const TOI_DA = 6000; // số khoá giữ lại, bỏ dần cái cũ
const LAN_NGU_CANH = 2; // cùng ngữ cảnh: xác nhận 2 lần là tự làm
const LAN_CHUNG = 3; // khác ngữ cảnh: cần 3 lần và chưa từng trái ngược

export const taoKho = () => ({ v: 1, tu: {} });
const loi = (t) => chuanThanh(tachLoi(t)[1].toLowerCase());

/** Chữ đứng ngay trước và sau trong cùng câu, hoặc ''. */
function nguCanh(tu, i) {
  let a = i - 1;
  while (a >= 0 && !tu[a].t) a--;
  let b = i + 1;
  while (b < tu.length && !tu[b].t) b++;
  const lien = (x, y) => tu[x] && tu[y] && !tu[x].xuong && !tachLoi(tu[x].t)[2] && !tachLoi(tu[y].t)[0];
  return { truoc: lien(a, i) ? loi(tu[a].t) : '', sau: lien(i, b) ? loi(tu[b].t) : '' };
}
const cacKhoa = (ocr, { truoc, sau }) => [truoc && `<${truoc} ${ocr}`, sau && `>${ocr} ${sau}`].filter(Boolean);

function ghiNho(kho, ocr, dung, canh) {
  const luc = Date.now();
  for (const k of [`=${ocr}`, ...cacKhoa(ocr, canh)]) {
    const m = (kho.tu[k] ??= {});
    // Lần này nói khác lần trước thì tin lần này hơn.
    for (const d of Object.keys(m)) if (d !== dung && k[0] !== '=' && (m[d][0] -= 2) <= 0) delete m[d];
    m[dung] = [(m[dung]?.[0] || 0) + 1, luc];
  }
  const ks = Object.keys(kho.tu);
  if (ks.length > TOI_DA) {
    const moi = (k) => Math.max(...Object.values(kho.tu[k]).map((x) => x[1]));
    ks.sort((a, b) => moi(a) - moi(b));
    for (const k of ks.slice(0, ks.length - TOI_DA * 0.9)) delete kho.tu[k];
  }
}

/** Lựa chọn nhiều phiếu nhất của một khoá. */
function nhat(kho, k) {
  const ds = Object.entries(kho.tu[k] || {}).sort((a, b) => b[1][0] - a[1][0]);
  return ds.length ? { dung: ds[0][0], n: ds[0][1][0], nhi: ds[1]?.[1][0] || 0 } : null;
}

/** @returns {{dung: string, chac: boolean} | null} */
function hoi(kho, ocr, canh, td) {
  const theoCanh = cacKhoa(ocr, canh).map((k) => nhat(kho, k)).filter(Boolean);
  const ro = theoCanh.filter((e) => e.n >= LAN_NGU_CANH && e.n >= 3 * e.nhi);
  if (ro.length) return ro.every((e) => e.dung === ro[0].dung) ? { dung: ro[0].dung, chac: true } : null;
  if (theoCanh.length) return { dung: theoCanh[0].dung, chac: false };
  const c = nhat(kho, `=${ocr}`);
  if (!c) return null;
  // Chữ có thật thì có thể đúng ở chỗ khác, nên không tự đổi khi chưa gặp ngữ cảnh này.
  return { dung: c.dung, chac: c.n >= LAN_CHUNG && c.nhi === 0 && (c.dung === ocr || !laAmTiet(td, ocr)) };
}

/**
 * Ghi vào kho những chữ người dùng đã xác nhận (daSua) mà chưa học. Sửa thẳng kho.
 * Mỗi chữ cần có goc: chữ máy đọc được lúc đầu.
 * @returns {{tu: any[], so: number}} danh sách từ đã đánh dấu daHoc, và số chữ vừa học
 */
export function hocChu(kho, tu) {
  let so = 0;
  const ra = tu.map((w, i) => {
    if (!w.daSua || w.daHoc || !w.goc || !w.t || /\s/.test(w.t.trim())) return w;
    const [ocr, dung] = [loi(w.goc), loi(w.t)];
    if (!ocr || !dung || !/\p{L}/u.test(dung)) return w; // số liệu thì mỗi nơi một khác, không học
    ghiNho(kho, ocr, dung, nguCanh(tu, i));
    so++;
    return { ...w, daHoc: true };
  });
  return { tu: ra, so };
}

/**
 * Áp dụng điều đã học: chữ chắc chắn thì tự sửa hoặc thôi tô vàng, chưa chắc thì đưa lên gợi ý đầu.
 * @returns {{tu: any[], so: number}} so: số chỗ tự sửa hoặc thôi tô vàng
 */
export function apDungHoc(kho, tu, td) {
  let so = 0;
  const ra = tu.map((w, i) => {
    if (!w.t || w.daSua || w.tuHoc) return w;
    const [a, giua, c] = tachLoi(w.t);
    const ocr = loi(w.t);
    if (!ocr) return w;
    const r = hoi(kho, ocr, nguCanh(tu, i), td);
    if (!r) return w;
    const moi = a + theoHoa(giua, r.dung) + c;
    if (r.dung === ocr) {
      // Máy đọc quá mờ thì vẫn nên hỏi, dù chữ này từng đúng.
      if (!r.chac || !w.nghi || w.tin < 25) return w;
      so++;
      return { ...w, nghi: false, tuHoc: true };
    }
    if (r.chac) {
      so++;
      return { ...w, goc: w.goc || w.t, t: moi, nghi: false, tuHoc: true };
    }
    return { ...w, nghi: true, goiY: [moi, ...(w.goiY || []).filter((x) => x !== moi)].slice(0, 3) };
  });
  return { tu: ra, so };
}

/** Thêm chữ và cụm từ đã học vào từ điển, để cụm quen cũng bắt được các kiểu đọc sai khác. */
export function lamDay(td, kho) {
  const [chu, cap] = [[], []];
  for (const [k, m] of Object.entries(kho.tu))
    for (const [d, [n]] of Object.entries(m)) {
      if (n < LAN_NGU_CANH || !/^\p{L}+$/u.test(d)) continue;
      if (k[0] === '=') chu.push([d, n]);
      else if (k[0] === '<') cap.push(k.slice(1, k.lastIndexOf(' ')) + ' ' + d);
      else cap.push(d + ' ' + k.slice(k.lastIndexOf(' ') + 1));
    }
  if (!chu.length && !cap.length) return td;
  const am = new Map(td.am);
  const khung = new Map(td.khung);
  for (const [d, n] of chu) {
    if (am.has(d)) continue;
    am.set(d, n);
    khung.set(boDau(d), [...(khung.get(boDau(d)) || []), d]);
  }
  return { am, khung, cap: new Set([...td.cap, ...cap]) };
}

/** Những chữ đã học, mới nhất trước. @returns {{ocr: string, dung: string, lan: number}[]} */
export function dsDaHoc(kho) {
  return Object.entries(kho.tu)
    .filter(([k]) => k[0] === '=')
    .flatMap(([k, m]) => Object.entries(m).map(([dung, [lan, luc]]) => ({ ocr: k.slice(1), dung, lan, luc })))
    .sort((a, b) => b.luc - a.luc);
}
/** Quên một chữ: bỏ mọi điều đã học từ chữ máy đọc này. */
export function quenChu(kho, ocr) {
  for (const k of Object.keys(kho.tu)) if (k === `=${ocr}` || (k[0] === '<' && k.endsWith(' ' + ocr)) || (k[0] === '>' && k.startsWith(`>${ocr} `))) delete kho.tu[k];
}

// ---------- Học chung giữa nhiều người ----------
// Chỉ trao đổi từng mẩu [khoá, chữ đúng]: một chữ, kèm nhiều nhất một chữ đứng cạnh. Không có câu văn, tên riêng hay số liệu.
const CHU_THUONG = /^\p{Ll}{1,12}$/u;
const GAN_CHU = /^[^\s\p{Lu}<>=]{1,14}$/u; // chữ máy đọc sai có thể lẫn dấu câu hay một chữ số
const khongHoa = (t) => tachLoi(t)[1] === tachLoi(t)[1].toLowerCase();
const docSaiDuoc = (t) => GAN_CHU.test(t) && (t.match(/\d/g) || []).length < 2 && /\p{L}/u.test(t);

/** Mẩu này có đúng dạng được phép trao đổi không. Phía nhận cũng phải kiểm lại bằng hàm này. */
export function mauHopLe(khoa, dung) {
  if (typeof khoa !== 'string' || typeof dung !== 'string' || khoa !== khoa.normalize('NFC') || !CHU_THUONG.test(dung)) return false;
  const p = khoa.slice(1).split(' ');
  if (khoa[0] === '=') return p.length === 1 && docSaiDuoc(p[0]);
  if (khoa[0] === '<') return p.length === 2 && CHU_THUONG.test(p[0]) && docSaiDuoc(p[1]);
  return khoa[0] === '>' && p.length === 2 && docSaiDuoc(p[0]) && CHU_THUONG.test(p[1]);
}

/**
 * Chọn những điều vừa học được phép góp cho mọi người. Gọi trước hocChu, vì hocChu đánh dấu chữ đã học.
 * Chữ viết hoa bị bỏ, vì có thể là tên người, tên cơ quan. Kết quả đã trộn, không còn theo thứ tự trong văn bản.
 * @returns {[string, string][]}
 */
export function chonGop(tu, td) {
  const ra = new Map();
  tu.forEach((w, i) => {
    if (!w.daSua || w.daHoc || !w.goc || !w.t || /\s/.test(w.t.trim()) || !khongHoa(w.t) || !khongHoa(w.goc)) return;
    const [ocr, dung] = [loi(w.goc), loi(w.t)];
    const canh = nguCanh(tu, i);
    const gan = (d) => {
      let k = i + d;
      while (tu[k] && !tu[k].t) k += d;
      return tu[k] && khongHoa(tu[k].t);
    };
    if (!gan(-1)) canh.truoc = '';
    if (!gan(1)) canh.sau = '';
    // Chữ có thật thì đúng sai tuỳ chỗ, đứng một mình không nói lên gì.
    for (const k of [!laAmTiet(td, ocr) && `=${ocr}`, ...cacKhoa(ocr, canh)]) if (k && mauHopLe(k, dung)) ra.set(k + '\n' + dung, [k, dung]);
  });
  return [...ra.keys()].sort().map((k) => ra.get(k));
}

/**
 * Ghép điều nhiều người cùng xác nhận vào kho riêng, trả về kho mới để đọc; kho riêng không đổi.
 * Điều người này đã tự dạy luôn được ưu tiên. Chữ có thật thì ý kiến chung chỉ là gợi ý, không tự sửa.
 * @param {{tu: Record<string, Record<string, number>>}} chung số người xác nhận từng chữ
 */
export function gopKho(rieng, chung, td) {
  const tu = { ...rieng?.tu };
  for (const [k, m] of Object.entries(chung?.tu || {})) {
    const ds = Object.entries(m).filter(([d, n]) => n >= 2 && mauHopLe(k, d)).sort((a, b) => b[1] - a[1]);
    if (!ds.length || (ds[1] && ds[0][1] < 3 * ds[1][1])) continue; // mọi người chưa thống nhất
    const [dung, nguoi] = ds[0];
    const ocr = k[0] === '<' ? k.slice(k.lastIndexOf(' ') + 1) : k.slice(1).split(' ')[0];
    const that = laAmTiet(td, ocr);
    if (that && k[0] === '=') continue;
    // Hai người thì mới là gợi ý, từ ba người trở lên máy mới tự làm.
    const n = that && dung !== ocr ? 1 : nguoi - 1;
    const cu = tu[k];
    if (!cu) tu[k] = { [dung]: [n, 0] };
    else if (Object.keys(cu).length === 1 && cu[dung]) tu[k] = { [dung]: [cu[dung][0] + n, cu[dung][1]] };
  }
  return { v: 1, tu };
}
