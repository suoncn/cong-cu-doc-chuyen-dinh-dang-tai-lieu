// Đọc chữ trong ảnh trang giấy (Tesseract, dữ liệu tiếng Việt).
import { createWorker } from 'tesseract.js';
import { mangLien } from './lam-phang.js';
import { chonChu, ghepLuot } from './doi-chieu.js';
import { apDungHoc, gopKho, lamDay } from './hoc-chu.js';
import { laChuThat, laVanBan } from './loc-chu.js';
import { timHinh } from './tim-hinh.js';
import { khuBong, net, sangJpeg, sangXam, tachMuc, taoCanvas, timKe, xoaKe } from './anh.js';
import { duongGoc, LoiCongCu } from './tai-nguyen.js';
import { docLai } from './doc-lai.js';
import { laAmTiet, napTuDien, soatDau, suaKieuCu, tachLoi } from './soat-dau.js';

// Hai máy đọc, mỗi máy một bộ dữ liệu chữ Việt; chạy song song rồi đối chiếu.
const BO = ['vie', 'viet2'];
const may = [];
let henTat;
async function moMay(i) {
  const g = duongGoc() + 'doc-chu/';
  const w = await createWorker(BO[i], 1, { workerPath: g + 'worker.min.js', corePath: g, langPath: g, workerBlobURL: false, gzip: true, logger: (m) => bao[i]?.(m), errorHandler: () => {} });
  await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '280' });
  return w;
}
const bao = [];
function layMay(i) {
  may[i] ??= moMay(i).catch((e) => {
    may[i] = undefined;
    throw new LoiCongCu('mang', 'Không tải được bộ đọc chữ. Kiểm tra mạng rồi thử lại.', e);
  });
  return may[i];
}
const tatMay = () => may.forEach((m, i) => (m?.then((z) => z.terminate()).catch(() => {}), (may[i] = undefined)));
export const napDocChu = () => Promise.all(BO.map((_, i) => layMay(i)));

const RONG = 2300; // bề ngang đọc tốt nhất cho khổ A4
/**
 * Đọc một trang ảnh.
 * @param {HTMLCanvasElement} c ảnh trang đã cắt phẳng
 * @param {{tienDo?: (phan: number) => void, rong?: number, cao?: number, tinHieu?: AbortSignal, kho?: any, chung?: any}} [tuyChon]
 *   rong, cao: khổ trang tính bằng pt nếu biết; tinHieu: để dừng giữa chừng, khi đó báo lỗi có ma là 'huy';
 *   kho: những chữ máy này đã học; chung: những chữ nhiều người cùng xác nhận (xem hoc-chu.js)
 * @returns {Promise<{rong:number, cao:number, tu:any[], ngang:any[], doc:any[], hinh:{x0,y0,x1,y1}[]}>} hinh: khung hình vẽ, tranh ảnh
 */
export async function docAnh(c, { tienDo, rong, cao, tinHieu, kho, chung } = {}) {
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
  const hinh = timHinh(d.data, w, h);
  const laTranh = (x, y) => hinh.some((t) => x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1);
  let x = khuBong(sangXam(d.data), w, h);
  // Hình không phải chữ: tô trắng trước khi đọc.
  for (const t of hinh) for (let y = Math.floor(t.y0); y < t.y1; y++) x.fill(255, y * w + Math.floor(t.x0), y * w + Math.ceil(t.x1));
  const muc = tachMuc(x, w, h);
  const ke = timKe(muc, w, h);
  // Kẻ mờ là nét in ở mặt sau lộ qua giấy: bỏ.
  const thuocBang = (k) => ke.doc.some((d) => d.x > k.x0 - 8 && d.x < k.x1 + 8 && k.y > d.y0 - 8 && k.y < d.y1 + 8);
  ke.ngang = ke.ngang.filter((k) => dam(x, k, w) || k.x1 - k.x0 > 0.3 * w || thuocBang(k));
  const gach = timGach(muc, ke, w, h);
  gach.ke = gach.ke.filter((k) => dam(x, k, w));
  x = xoaKe(x, ke.mat, w, h, 2);
  const ghi = (c, x) => {
    const g = net(c);
    const d = g.createImageData(w, h);
    for (let i = 0, j = 0; i < x.length; i++, j += 4) (d.data[j] = d.data[j + 1] = d.data[j + 2] = x[i]), (d.data[j + 3] = 255);
    g.putImageData(d, 0, 0);
    return c;
  };
  ghi(p, x);
  const p2 = ghi(taoCanvas(w, h), xoaKe(x, gach.mat, w, h, 1)); // lượt hai đọc bản đã xoá gạch chân ngắn

  const [ms, td] = await Promise.all([napDocChu(), napTuDien()]);
  xemHuy();
  // Khổ trang và tỉ lệ điểm ảnh -> pt
  rong ??= ngang ? 841.89 : 595.28;
  const s = rong / w;
  cao ??= h * s;
  const gopLuot = async (k1, k2, ms, anh) => {
    const tu = [];
    const layDong = (k) => (k.blocks || []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines));
    const cacDong = layDong(k1);
    const phang = (l) => l.words.map((t) => ({ t: donTu(t), tin: t.confidence, ...t.bbox, goc: t }));
    const chinh = cacDong.flatMap(phang);
    const { cap, thua } = ghepLuot(chinh, layDong(k2).flatMap(phang));
    const phuCua = new Map(chinh.map((e, i) => [e.goc, cap[i]]));
    themSot(cacDong, thua, td, phuCua);
    // Lượt kia cũng đọc ra đúng chữ này thì đáng tin hơn, đừng vứt đi vì lượt này mờ.
    for (const l of cacDong) for (const t of l.words) if (phuCua.get(t)?.t === donTu(t)) t.confidence = Math.max(t.confidence, phuCua.get(t).tin, 45);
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
        tu.push({ t: donTu(t), tin: t.confidence, x0: t.bbox.x0 * s, x1: t.bbox.x1 * s, y0: t.bbox.y0 * s, y1: t.bbox.y1 * s, y: chan * s, co: cos.get(t).co * s, doCo: cos.get(t), dong, phu: phuCua.get(t) || undefined });
      });
      if (ws.length) dong++;
    }
    // Chỗ đáng ngờ: hai lượt khác nhau, độ tin thấp, chữ không có thật, hoặc có gạch chân (thường là chữ nghiêng)
    const duoi = [...ke.ngang, ...gach.ke];
    const px = tu.map((t) => ({ t: t.t, tin: t.tin, x0: t.x0 / s, x1: t.x1 / s, y0: t.y0 / s, y1: t.y1 / s, cao: t.co / s, dong: t.dong, goc: t }));
    for (const t of px) {
      const g = t.goc;
      const c = tachLoi(t.t)[1].toLowerCase();
      t.ngo = !g.phu || g.phu.t !== t.t || Math.max(t.tin, g.phu.tin) < 70 || (/^\p{L}+$/u.test(c) && !laAmTiet(td, c)) || duoi.some((e) => e.y > g.y / s && e.y - g.y / s < 0.45 * t.cao && Math.min(e.x1, t.x1) - Math.max(e.x0, t.x0) > 0.5 * (t.x1 - t.x0));
    }
    await docLai(ms, anh, px, td);
    return px.map((t) => (t.goc ? Object.assign(t.goc, { them: t.them }) : { ...px.find((k) => k.goc && k.dong === t.dong).goc, t: t.t, tin: t.tin, x0: t.x0 * s, x1: t.x1 * s, y0: t.y0 * s, y1: t.y1 * s, phu: undefined, them: undefined }));
  };
  const phan = [0, 0];
  BO.forEach((_, i) => (bao[i] = (e) => e.status === 'recognizing text' && ((phan[i] = Math.max(phan[i], e.progress)), tienDo?.((phan[0] + phan[1]) * 0.42 + (phan[0] + phan[1] > 1.99 ? 0.1 : 0)))));
  let kq;
  let kq2;
  let tu = [];
  try {
    // Tesseract không tự dừng được: muốn dừng thì tắt hẳn, lần sau mở lại.
    const dung = new Promise((_, hong) => tinHieu?.addEventListener('abort', hong, { once: true }));
    dung.catch(() => {});
    const doc = (i, c) => ms[i].recognize(c, {}, { text: false, blocks: true }).then((r) => r.data);
    // Bộ dữ liệu thứ hai đọc trội hơn nên lấy làm lượt chính.
    [kq, kq2] = await Promise.race([Promise.all([doc(1, p), doc(0, p2)]), dung]);
    tu = await Promise.race([gopLuot(kq, kq2, ms, p2), dung]);
  } catch (e) {
    tatMay();
    xemHuy();
    throw new LoiCongCu('doc-chu', 'Không đọc được chữ trong ảnh này.', e);
  } finally {
    bao.length = 0;
    henTat = setTimeout(tatMay, 120_000);
  }

  chuanCo(tu);
  danhDauDoan(tu);
  chonChu(tu, td);
  // Hai lượt tách chữ khác nhau: "-" + "Lưu" và "-Lưu"
  tu.forEach((t, i) => i && tu[i - 1].dong === t.dong && tu[i - 1].t === '-' && /^-./.test(t.t) && (t.t = t.t.slice(1)));
  dauTron(tu, muc, w, h, s);
  if (chung) kho = gopKho(kho, chung, td);
  soatDau(tu, kho ? lamDay(td, kho) : td);
  suaKieuCu(tu, td);
  // Hai lượt đọc khác nhau thì chữ của lượt kia là gợi ý đáng xem nhất.
  for (const w of tu) if (w.nghi && w.khac?.length) w.goiY = [...new Set([...(w.ganNhu ? w.goiY.slice(0, 1) : []), ...w.khac.filter((t) => laChuThat(t, 70, td)), ...w.goiY])].slice(0, 3);
  if (kho) tu = apDungHoc(kho, tu, td).tu;
  const ngoai = (x, y) => !laTranh(x, y);
  return {
    rong,
    cao,
    tu,
    ngang: [...ke.ngang, ...gach.ke].filter((e) => ngoai((e.x0 + e.x1) / 2, e.y)).map((e) => ({ x0: e.x0 * s, x1: e.x1 * s, y: e.y * s })),
    doc: ke.doc.filter((e) => ngoai(e.x, (e.y0 + e.y1) / 2)).map((e) => ({ x: e.x * s, y0: e.y0 * s, y1: e.y1 * s })),
    hinh: await Promise.all(hinh.map((t) => catHinh(c, { rong, cao }, { x0: t.x0 * s, y0: t.y0 * s, x1: t.x1 * s, y1: t.y1 * s }, t.net))),
  };
}

/**
 * Cắt một hình ra khỏi ảnh trang.
 * @param {HTMLCanvasElement} c ảnh trang @param {{rong:number,cao:number}} kho khổ trang (pt) @param {{x0,y0,x1,y1}} o khung hình (pt)
 * @returns {Promise<{x0,y0,x1,y1,tep:Blob}>}
 */
export async function catHinh(c, { rong, cao }, o, net_ = false) {
  const [kx, ky] = [c.width / rong, c.height / cao];
  const v = taoCanvas(Math.max(2, (o.x1 - o.x0) * kx), Math.max(2, (o.y1 - o.y0) * ky));
  net(v).drawImage(c, Math.round(o.x0 * kx), Math.round(o.y0 * ky), v.width, v.height, 0, 0, v.width, v.height);
  if (net_) {
    // Hình vẽ nét: bỏ vệt mờ của mặt sau, giữ nét đậm
    const g = net(v);
    const d = g.getImageData(0, 0, v.width, v.height);
    for (let i = 0; i < d.data.length; i++) if (i % 4 !== 3) d.data[i] = Math.max(0, Math.min(255, ((d.data[i] - 40) * 255) / 120));
    g.putImageData(d, 0, 0);
  }
  const tep = await sangJpeg(v, 0.9, net_ ? 'image/png' : 'image/jpeg');
  return { ...o, tep };
}

/** Đường ngang có nét mực đậm thật không. */
function dam(x, k, w) {
  let [t, n] = [0, 0];
  for (let i = Math.round(k.x0); i < k.x1; i += 2) {
    let v = 255;
    for (let d = -2; d <= 2; d++) v = Math.min(v, x[(Math.round(k.y) + d) * w + i] ?? 255);
    t += v < 130;
    n++;
  }
  return t > 0.6 * n;
}

/** Gạch chân ngắn (dưới một hai từ), quá ngắn để tính là đường kẻ: phía trên có chữ, phía dưới trống. */
function timGach(muc, ke, w, h) {
  const con = muc.slice();
  for (let i = 0; i < con.length; i++) if (ke.mat[i]) con[i] = 0;
  const g = timKe(con, w, h, { daiNgang: w / 48, daiDoc: h, dayToiDa: 9 });
  const mat = new Uint8Array(muc.length);
  const nhan = g.ngang.filter((k) => {
    let [tren, duoi, n] = [0, 0, 0];
    for (let x = Math.round(k.x0); x < k.x1; x += 2) {
      n++;
      let [a, b] = [0, 0];
      for (let d = 7; d <= 30; d += 2) {
        const [u, v] = [Math.round(k.y) - d, Math.round(k.y) + d];
        if (u >= 0) a |= con[u * w + x];
        if (v < h && d < 20) b |= con[v * w + x];
      }
      tren += a;
      duoi += b;
    }
    return tren > 0.45 * n && duoi < 0.4 * n;
  });
  for (const k of nhan) for (let y = Math.max(0, Math.round(k.y) - 5); y <= Math.min(h - 1, Math.round(k.y) + 5); y++) for (let x = Math.floor(k.x0); x < k.x1; x++) if (g.mat[y * w + x]) mat[y * w + x] = 1;
  return { ke: nhan, mat };
}

/** Chữ lượt chính bỏ sót mà lượt phụ đọc được chắc chắn: chèn vào đúng dòng. */
function themSot(cacDong, thua, td, phuCua) {
  for (const e of thua) {
    if (!laChuThat(e.t, e.tin, td) || e.tin < 60) continue;
    const yg = (e.y0 + e.y1) / 2;
    const l = cacDong.find((l) => yg > l.bbox.y0 && yg < l.bbox.y1 && e.x1 > l.bbox.x0 - 60 && e.x0 < l.bbox.x1 + 60);
    if (!l) continue;
    // chỗ đó lượt chính đã có chữ rồi thì thôi
    if (l.words.some((t) => Math.min(t.bbox.x1, e.x1) - Math.max(t.bbox.x0, e.x0) > 0.3 * Math.min(e.x1 - e.x0, t.bbox.x1 - t.bbox.x0))) continue;
    const i = l.words.findIndex((t) => t.bbox.x0 > e.x0);
    l.words.splice(i < 0 ? l.words.length : i, 0, e.goc);
    phuCua.set(e.goc, null);
  }
}

/** Chấm tròn đầu dòng hay bị đọc thành ®, ©, e hoặc bị bỏ sót: tìm thẳng trên ảnh đốm mực tròn, đặc đứng trước dòng. */
function dauTron(tu, muc, w, h, s) {
  const co = tu.length ? tu.map((t) => t.co).sort((a, b) => a - b)[tu.length >> 1] / s : 0;
  if (!co) return;
  const tron = mangLien(muc, w, h).filter((e) => {
    const [bw, bh] = [e.x1 - e.x0 + 1, e.y1 - e.y0 + 1];
    return bw > 0.2 * co && bw < 0.62 * co && bh > 0.2 * co && bh < 0.62 * co && Math.max(bw, bh) < 1.45 * Math.min(bw, bh) && e.n > 0.66 * bw * bh;
  });
  for (let i = tu.length - 1; i >= 0; i--) {
    const t = tu[i];
    if (i && tu[i - 1].dong === t.dong) continue; // chỉ xét chữ đầu dòng
    const [x0, y0, y1] = [t.x0 / s, t.y0 / s, t.y1 / s];
    const laDau = t.t.length <= 2 && tu[i + 1]?.dong === t.dong && !/^\d/.test(t.t);
    const e = tron.find((e) => {
      const y = (e.y0 + e.y1) / 2;
      return y > y0 - 0.2 * co && y < y1 + 0.2 * co && (laDau ? Math.abs(e.x0 - x0) < 0.4 * co : e.x1 < x0 - 0.2 * co && e.x1 > x0 - 2.5 * co);
    });
    if (!e) {
      if (laDau && /^[®©●•¤*]$/.test(t.t)) t.t = '•'; // chấm tròn in lem, không còn tròn hẳn
      continue;
    }
    if (laDau) Object.assign(t, { t: '•', tin: 95 });
    else tu.splice(i, 0, { ...t, t: '•', tin: 95, x0: e.x0 * s, x1: e.x1 * s, y0: e.y0 * s, y1: e.y1 * s, khac: undefined });
  }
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
  if (/^[|⁄\\¦_]+$/.test(s)) return true;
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
    const { do: tin, hoa, mot, soKt } = t.doCo;
    delete t.doCo;
    t.co = !tin || (r > 0.78 && r < 1.17) || (r > 1 && !hoa && (!mot || (r < 1.3 && soKt < 40))) ? than : Math.max(7, Math.round(than * r));
  }
}

function danhDauDoan(tu) {
  for (let i = 0; i < tu.length; i++) {
    const a = tu[i];
    const b = tu[i + 1];
    a.xuong = !b || (a.dong !== b.dong && (b.y - a.y > 2 * a.co || b.y < a.y - a.co || Math.abs(a.co - b.co) > 1));
  }
}

/** Bề ngang của chuỗi in phông Times New Roman cỡ 1. */
const RONG_TIMES = { ' ': 0.25, i: 0.278, l: 0.278, j: 0.278, t: 0.278, f: 0.333, r: 0.333, s: 0.389, I: 0.333, J: 0.389, m: 0.778, w: 0.722, M: 0.889, W: 0.944, '.': 0.25, ',': 0.25, ':': 0.278, ';': 0.278, '(': 0.333, ')': 0.333, '-': 0.333, '/': 0.278, a: 0.444, c: 0.444, e: 0.444, z: 0.444 };
function rongTimes(s) {
  let r = 0;
  for (const c of s) {
    const g = c.normalize('NFD')[0];
    r += RONG_TIMES[g] ?? (/\p{Lu}/u.test(g) ? 0.68 : 0.5);
  }
  return r;
}

/** Đổi kết quả đọc (đã soát) thành dữ liệu cho bộ dựng trang. */
export async function sangTrang(kq) {
  const tu = kq.tu.filter((t) => t.t.trim());
  const theoDong = new Map();
  for (const t of tu) theoDong.set(t.dong, [...(theoDong.get(t.dong) || []), t]);
  const chu = [];
  for (const ds of theoDong.values()) {
    // Trang nắn chưa phẳng hẳn thì chân chữ còn lên xuống: cả dòng lấy chung một độ cao, để không bị chẻ đôi.
    const ys = ds.map((t) => t.y).sort((a, b) => a - b);
    const y = ys[ys.length >> 1];
    const s = ds.map((t) => t.t).join(' ');
    // Văn bản hành chính: dòng toàn chữ hoa thường in đậm.
    const hoa = (s.match(/\p{Lu}/gu) || []).length;
    const thuong = (s.match(/\p{Ll}/gu) || []).length;
    const dam = hoa >= 6 && thuong <= 0.1 * hoa;
    for (const t of ds) chu.push({ t: t.t, x0: t.x0, x1: t.x1, y, co: t.co, dam, ng: !!t.ng, font: 'Times New Roman' });
  }
  // Phông trong sách thường rộng hơn Times: giãn chữ cho mỗi dòng chứa số chữ gần như bản gốc.
  const tiLe = [];
  for (const ds of theoDong.values()) {
    const dai = ds[ds.length - 1].x1 - ds[0].x0;
    const s = ds.map((t) => t.t).join(' ');
    const ho = ds.some((t, i) => i && t.x0 - ds[i - 1].x1 > 1.2 * t.co); // dòng có cột, có tab
    if (s.length > 25 && !ho) tiLe.push([(dai - rongTimes(s) * ds[0].co) / s.length, ds[0].co]);
  }
  const them = tiLe.map((e) => e[0]).sort((a, b) => a - b)[tiLe.length >> 1] || 0;
  // giãn dưới mức mắt nhận ra; thu hẹp thì ít hơn
  if (tiLe.length > 4) for (const c of chu) c.gian = Math.max(-0.3, Math.min(0.8, them));
  const hinh = await Promise.all((kq.hinh || []).map(async (h) => ({ x0: h.x0, y0: h.y0, x1: h.x1, y1: h.y1, kieu: h.tep.type === 'image/png' ? 'png' : 'jpg', byte: new Uint8Array(await h.tep.arrayBuffer()) })));
  return { rong: kq.rong, cao: kq.cao, chu, ngang: kq.ngang, doc: kq.doc, anh: [], hinh };
}
