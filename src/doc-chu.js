// Đọc chữ trong ảnh trang giấy (Tesseract, dữ liệu tiếng Việt).
import { createWorker } from 'tesseract.js';
import { apDungHoc, lamDay } from './hoc-chu.js';
import { laVanBan } from './loc-chu.js';
import { phanVung, xetGiay } from './lam-sach.js';
import { khuBong, net, sangXam, tachMuc, taoCanvas, timKe, xoaKe } from './anh.js';
import { duongGoc, LoiCongCu } from './tai-nguyen.js';
import { napTuDien, soatDau } from './soat-dau.js';

let may;
let henTat;
async function moMay() {
  const g = duongGoc() + 'doc-chu/';
  const w = await createWorker('vie', 1, { workerPath: g + 'worker.min.js', corePath: g, langPath: g, workerBlobURL: false, gzip: true, logger: (m) => w0.bao?.(m), errorHandler: () => {} });
  await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '280' });
  return w;
}
const w0 = { bao: null };
export function napDocChu() {
  may ??= moMay().catch((e) => {
    may = undefined;
    throw new LoiCongCu('mang', 'Không tải được bộ đọc chữ. Kiểm tra mạng rồi thử lại.', e);
  });
  return may;
}

const RONG = 2300; // bề ngang đọc tốt nhất cho khổ A4
/**
 * Đọc một trang ảnh.
 * @param {HTMLCanvasElement} c ảnh trang đã cắt phẳng
 * @param {{tienDo?: (phan: number) => void, rong?: number, cao?: number, tinHieu?: AbortSignal, kho?: any}} [tuyChon]
 *   rong, cao: khổ trang tính bằng pt nếu biết; tinHieu: để dừng giữa chừng, khi đó báo lỗi có ma là 'huy';
 *   kho: những chữ đã học (xem hoc-chu.js)
 * @returns {Promise<{rong:number, cao:number, tu:any[], ngang:any[], doc:any[]}>}
 */
export async function docAnh(c, { tienDo, rong, cao, tinHieu, kho } = {}) {
  const xemHuy = () => {
    if (tinHieu?.aborted) throw new LoiCongCu('huy', 'Đã dừng đọc chữ.');
  };
  xemHuy();
  clearTimeout(henTat);
  const ngang = c.width > c.height;
  const k = (ngang ? RONG * 1.414 : RONG) / c.width;
  const [w, h] = [Math.round(c.width * k), Math.round(c.height * k)];
  if (h > 9000) throw new LoiCongCu('qua-dai', 'Ảnh quá dài. Cắt thành từng trang rồi thử lại.');
  const p = taoCanvas(w, h);
  const g = net(p);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h);
  const laTranh = vungTranh(d.data, w, h);
  let x = khuBong(sangXam(d.data), w, h);
  const ke = timKe(tachMuc(x, w, h), w, h);
  x = xoaKe(x, ke.mat, w, h, 2);
  for (let i = 0, j = 0; i < x.length; i++, j += 4) (d.data[j] = d.data[j + 1] = d.data[j + 2] = x[i]), (d.data[j + 3] = 255);
  g.putImageData(d, 0, 0);

  const [m, td] = await Promise.all([napDocChu(), napTuDien()]);
  xemHuy();
  w0.bao = (e) => e.status === 'recognizing text' && tienDo?.(e.progress);
  let kq;
  try {
    // Tesseract không tự dừng được: muốn dừng thì tắt hẳn, lần sau mở lại.
    const dung = new Promise((_, hong) => tinHieu?.addEventListener('abort', hong, { once: true }));
    dung.catch(() => {});
    kq = (await Promise.race([m.recognize(p, {}, { text: false, blocks: true }), dung])).data;
  } catch (e) {
    may = undefined;
    m.terminate().catch(() => {});
    xemHuy();
    throw new LoiCongCu('doc-chu', 'Không đọc được chữ trong ảnh này.', e);
  } finally {
    w0.bao = null;
    henTat = setTimeout(() => {
      may?.then((z) => z.terminate()).catch(() => {});
      may = undefined;
    }, 120_000);
  }

  rong ??= ngang ? 841.89 : 595.28;
  const s = rong / w;
  cao ??= h * s;
  let tu = [];
  const cacDong = (kq.blocks || []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines));
  const cosDong = new Map(cacDong.map((l) => [l, coCum(l)]));
  const cacCum = [...new Set([...cosDong.values()].flatMap((m) => [...m.values()]))];
  // Mẩu vụn (1–3 ký tự) nằm chồng lên một cụm chữ dài là nét bị đọc lặp.
  const vun = (a) =>
    a.soKt <= 3 &&
    cacCum.some((b) => b !== a && b.soKt > 6 && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.6 * (a.x1 - a.x0) && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.1 * (a.y1 - a.y0));
  let dong = 0;
  for (const l of cacDong) {
    const cos = cosDong.get(l);
    const ws = l.words.filter((t) => !vun(cos.get(t)) && !laRac(t, cos.get(t).co, w) && !(t.confidence < 65 && deLen(t, l, cacDong)));
    // Phần dòng nằm trong tranh và phần nằm ngoài được xét riêng.
    for (const trong of [true, false]) {
      const nhom = ws.filter((t) => laTranh((t.bbox.x0 + t.bbox.x1) / 2, (t.bbox.y0 + t.bbox.y1) / 2) === trong);
      if (nhom.length && !laVanBan(nhom.map((t) => ({ t: donTu(t), tin: t.confidence })), td, trong)) for (const t of nhom) ws.splice(ws.indexOf(t), 1);
    }
    ws.forEach((t) => {
      const chan = chanChu(l, (t.bbox.x0 + t.bbox.x1) / 2);
      tu.push({ t: donTu(t), tin: t.confidence, x0: t.bbox.x0 * s, x1: t.bbox.x1 * s, y0: t.bbox.y0 * s, y1: t.bbox.y1 * s, y: chan * s, co: cos.get(t).co * s, doCo: cos.get(t), dong });
    });
    if (ws.length) dong++;
  }
  chuanCo(tu);
  danhDauDoan(tu);
  soatDau(tu, kho ? lamDay(td, kho) : td);
  if (kho) tu = apDungHoc(kho, tu, td).tu;
  return { rong, cao, tu, ngang: ke.ngang.filter((e) => !laTranh((e.x0 + e.x1) / 2, e.y)).map((e) => ({ x0: e.x0 * s, x1: e.x1 * s, y: e.y * s })), doc: ke.doc.filter((e) => !laTranh(e.x, (e.y0 + e.y1) / 2)).map((e) => ({ x: e.x * s, y0: e.y0 * s, y1: e.y1 * s })) };
}

/** Hàm cho biết một điểm có nằm trong tranh ảnh không. Mảng màu phẳng (ô bảng tô nền) không tính là tranh. */
function vungTranh(d, w, h) {
  const g = xetGiay(d, w, h);
  // Trang đã sạch thì giấy trắng đều: ô nào kém trắng là tranh, dù màu chuyển rất êm.
  let [n, trang] = [0, 0];
  for (let i = 0; i < g.giay.length; i++) if (g.giay[i]) n++, (trang += g.sang[i] > 0.96 * g.moc);
  if (trang > 0.6 * n) for (let i = 0; i < g.giay.length; i++) if (g.sang[i] < 0.92 * g.moc) g.giay[i] = 0;
  // Chỗ sáng trong ảnh trông như giấy nên một ảnh hay bị tách thành vài mảnh: gộp các mảnh sát nhau.
  const gop = [];
  for (let t of phanVung(g).tranh) {
    if (t.kin < 0.25) continue;
    for (let i = gop.length - 1; i >= 0; i--) {
      const k = gop[i];
      if (t.x0 > k.x1 + 0.02 || k.x0 > t.x1 + 0.02 || t.y0 > k.y1 + 0.02 || k.y0 > t.y1 + 0.02) continue;
      t = { x0: Math.min(t.x0, k.x0), x1: Math.max(t.x1, k.x1), y0: Math.min(t.y0, k.y0), y1: Math.max(t.y1, k.y1) };
      gop.splice(i, 1);
      i = gop.length;
    }
    gop.push(t);
  }
  const ds = gop.filter((t) => {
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
  const le = 0.012;
  return (x, y) => ds.some((t) => x > (t.x0 - le) * w && x < (t.x1 + le) * w && y > (t.y0 - le / 2) * h && y < (t.y1 + le / 2) * h);
}

/** Bỏ chấm vụn dính sau chữ (thường là vết kẻ bảng còn sót). */
const donTu = (t) => t.text.normalize('NFC').replace(/([\p{L}\p{N}])(\.{2,}|[|_¦]+)$/u, (m, a, b) => (t.confidence < 80 ? a : m));

function chanChu(l, x) {
  const b = l.baseline;
  if (!b || b.x1 === b.x0) return l.bbox.y1;
  return b.y0 + ((b.y1 - b.y0) * (x - b.x0)) / (b.x1 - b.x0);
}
/** Độ cao trên và dưới chân chữ của một từ in cỡ 1, theo phông Times New Roman. */
function khungTu(t) {
  let tren = 0;
  let duoi = 0;
  for (const c of t) {
    const n = c.normalize('NFD');
    const g = n[0];
    const dau = (n.match(/[\u0300-\u030a\u0342]/g) || []).length; // dấu nằm trên
    if (/\p{Lu}/u.test(g)) tren = Math.max(tren, [0.662, 0.88, 0.99][Math.min(dau, 2)]);
    else if (/[bdđfhklij0-9()/?!%"'“”]/.test(g)) tren = Math.max(tren, 0.68);
    else if (g === 't') tren = Math.max(tren, 0.58);
    else if (/\p{Ll}/u.test(g)) tren = Math.max(tren, [0.455, 0.68, 0.82][Math.min(dau, 2)]);
    if (/[gjpqy()]/.test(g)) duoi = Math.max(duoi, 0.215);
    else if (n.includes('\u0323')) duoi = Math.max(duoi, 0.19);
    else if (/[,;]/.test(g)) duoi = Math.max(duoi, 0.14);
  }
  return tren + duoi;
}
/** Cỡ chữ (điểm ảnh) của từng cụm từ liền nhau trong một dòng. */
function coCum(l) {
  const ra = new Map();
  let cum = [];
  const xong = () => {
    const d = cum
      .map((t) => ({ c: (t.bbox.y1 - t.bbox.y0) / (khungTu(t.text) || 1), n: khungTu(t.text) ? t.text.length * (t.confidence > 60 ? 1 : 0.2) : 0 }))
      .sort((a, b) => a.c - b.c);
    let con = d.reduce((x, y) => x + y.n, 0) / 2;
    const g = d.find((e) => (con -= e.n) <= 0) || d[d.length >> 1];
    const s = cum.map((t) => t.text).join('');
    const soKt = (s.match(/[\p{L}\p{N}]/gu) || []).length;
    const e = {
      co: g.c,
      soKt,
      do: soKt >= 5, // cụm quá ngắn đo không đáng tin: để theo cỡ thân bài
      hoa: s === s.toUpperCase(),
      mot: cum.length === l.words.length,
      x0: Math.min(...cum.map((t) => t.bbox.x0)),
      x1: Math.max(...cum.map((t) => t.bbox.x1)),
      y0: Math.min(...cum.map((t) => t.bbox.y0)),
      y1: Math.max(...cum.map((t) => t.bbox.y1)),
    };
    cum.forEach((t) => ra.set(t, e));
    cum = [];
  };
  for (const t of l.words) {
    const c = cum[cum.length - 1];
    if (c && t.bbox.x0 - c.bbox.x1 > 1.3 * (l.bbox.y1 - l.bbox.y0)) xong();
    cum.push(t);
  }
  if (cum.length) xong();
  return ra;
}

/** Một nét chữ đôi khi bị đọc hai lần: bỏ bản kém tin hơn nằm đè lên dòng khác. */
function deLen(t, l, cacDong) {
  const a = t.bbox;
  return cacDong.some(
    (k) =>
      k !== l &&
      k.words.some((q) => {
        const b = q.bbox;
        const dt = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
        return q.confidence > t.confidence && dt > 0.35 * (a.x1 - a.x0) * (a.y1 - a.y0);
      }),
  );
}
function laRac(t, co, w) {
  const s = t.text.trim();
  if (!s) return true;
  const [bw, bh] = [t.bbox.x1 - t.bbox.x0, t.bbox.y1 - t.bbox.y0];
  if (t.confidence < 12 && s.length < 4) return true;
  if (t.confidence < 25 && s.length < 3) return true;
  if (!/[\p{L}\p{N}]/u.test(s) && t.confidence < 60) return true;
  if (/^[|_¦~`´'".,:;=—-]+$/.test(s) && (bh < 0.12 * co || t.confidence < 75) && !/^[-–:]$/.test(s)) return true;
  if ((t.bbox.x0 < 0.012 * w || t.bbox.x1 > 0.988 * w) && t.confidence < 60) return true; // mép giấy
  return bw < 2 || bh < 2;
}

/** Cỡ chữ đo từ ảnh lắc lư từng dòng: kéo về cỡ thân bài, chừa lại tiêu đề to hẳn. */
function chuanCo(tu) {
  if (!tu.length) return;
  const m = tu.filter((t) => t.doCo.do).map((t) => t.co).sort((a, b) => a - b);
  const g = m[m.length >> 1] || 13;
  const than = Math.abs(g - 13) < 1.6 ? 13 : Math.round(g * 2) / 2;
  for (const t of tu) {
    const r = t.co / g;
    // Tesseract đo khung chữ hơi lỏng: chỉ tin khi cụm chữ đủ dài và khác hẳn thân bài.
    const { do: tin, hoa, mot } = t.doCo;
    delete t.doCo;
    t.co = !tin || (r > 0.78 && r < 1.17) || (r > 1 && !hoa && !mot) ? than : Math.max(7, Math.round(than * r));
  }
}

function danhDauDoan(tu) {
  for (let i = 0; i < tu.length; i++) {
    const a = tu[i];
    const b = tu[i + 1];
    a.xuong = !b || (a.dong !== b.dong && (b.y - a.y > 2 * a.co || b.y < a.y - a.co || Math.abs(a.co - b.co) > 1));
  }
}

/** Đổi kết quả đọc (đã soát) thành dữ liệu cho bộ dựng trang. */
export function sangTrang(kq) {
  const chu = kq.tu.filter((t) => t.t.trim()).map((t) => ({ t: t.t, x0: t.x0, x1: t.x1, y: t.y, co: t.co, dam: false, ng: false, font: 'Times New Roman' }));
  // Văn bản hành chính: dòng toàn chữ hoa thường in đậm.
  const theoDong = new Map();
  kq.tu.forEach((t) => t.t.trim() && theoDong.set(t.dong, (theoDong.get(t.dong) || '') + ' ' + t.t));
  let i = 0;
  for (const t of kq.tu) {
    if (!t.t.trim()) continue;
    const s = theoDong.get(t.dong);
    const hoa = (s.match(/\p{Lu}/gu) || []).length;
    const thuong = (s.match(/\p{Ll}/gu) || []).length;
    chu[i++].dam = hoa >= 6 && thuong <= 0.1 * hoa;
  }
  return { rong: kq.rong, cao: kq.cao, chu, ngang: kq.ngang, doc: kq.doc, anh: [] };
}
