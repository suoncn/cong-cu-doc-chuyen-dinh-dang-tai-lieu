// Đọc PDF: chữ kèm vị trí, đường kẻ, ảnh. Dựng lại bố cục ở dung-trang.js.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { net, sangJpeg, taoCanvas } from './anh.js';
import { duongGoc, duongTep, LoiCongCu } from './tai-nguyen.js';

let worker;
async function caiWorker() {
  worker ??= duongTep('pdf.worker.mjs').then((u) => new pdfjs.PDFWorker({ port: new Worker(u, { type: 'module' }) }));
  return worker.catch((e) => {
    worker = undefined;
    throw e;
  });
}

export async function moPdf(tep) {
  const data = new Uint8Array(await tep.arrayBuffer());
  const w = await caiWorker();
  try {
    return await pdfjs.getDocument({ data, worker: w, standardFontDataUrl: duongGoc() + 'pdf/phong/', cMapUrl: duongGoc() + 'pdf/cmap/', wasmUrl: duongGoc() + 'pdf/wasm/', verbosity: 0, fontExtraProperties: true }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new LoiCongCu('mat-khau', 'File PDF đang đặt mật khẩu. Gỡ mật khẩu rồi thử lại.', e);
    throw new LoiCongCu('sai-loai', `“${tep.name || 'File này'}” không mở được. File có thể bị hỏng hoặc không phải PDF.`, e);
  }
}

/** Vẽ một trang ra canvas. cạnh dài khoảng `dai` điểm ảnh. */
export async function veTrang(trang, dai = 3260) {
  const g = trang.getViewport({ scale: 1 });
  const v = trang.getViewport({ scale: dai / Math.max(g.width, g.height) });
  const c = taoCanvas(v.width, v.height);
  await trang.render({ canvas: c, canvasContext: net(c), viewport: v, background: '#fff' }).promise;
  return c;
}

const nhan = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const diem = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Phông VNI và TCVN3 (.VnTime) lưu chữ bằng mã riêng, lấy ra sẽ thành chữ vô nghĩa. */
export const phongCu = (ten) => /(^|\+)\.?vn(time|arial|ari|times|book|aristote|h|3|courier|avant|mystical|shelley|univers|present|helvet|centur|cooper|park|south|exot|fut|comm)|(^|\+)vni[-\s]/i.test(ten);

/**
 * Đọc một trang thành dữ liệu cho bộ dựng trang.
 * @returns {Promise<import('./dung-trang.js').Trang & {phongLa: boolean, anhTo: boolean}>}
 */
export async function docTrang(trang, { layAnh = true } = {}) {
  const v = trang.getViewport({ scale: 1 });
  const [ops, nd] = await Promise.all([trang.getOperatorList(), trang.getTextContent({ disableNormalization: false })]);
  const O = pdfjs.OPS;

  const phong = new Map();
  const layPhong = (ma) => {
    if (!phong.has(ma)) {
      let ten = '';
      try {
        const f = trang.commonObjs.get(ma);
        ten = f?.name || '';
        phong.set(ma, { ten, dam: !!f?.bold || !!f?.black || /bold|black|heavy|demi/i.test(ten), ng: !!f?.italic || /italic|oblique/i.test(ten) });
      } catch {
        phong.set(ma, { ten, dam: false, ng: false });
      }
    }
    return phong.get(ma);
  };

  // --- đường kẻ, màu chữ và ảnh ---
  const ngang = [];
  const doc = [];
  const cho = [];
  const mauTai = [];
  let anhTo = false;
  let m = v.transform;
  let mau = '#000000';
  let day = 1;
  const chong = [];
  const ke = (x0, y0, x1, y1, d) => {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
    if (y1 - y0 <= 1.2 && x1 - x0 > 8) ngang.push({ x0, x1, y: (y0 + y1) / 2, day: d });
    else if (x1 - x0 <= 1.2 && y1 - y0 > 6) doc.push({ x: (x0 + x1) / 2, y0, y1, day: d });
  };
  const hinh = (x0, y0, x1, y1) => {
    // hình đặc: mảnh thì là đường kẻ
    const [w, h] = [x1 - x0, y1 - y0];
    if (h <= 3 && w > 8) ngang.push({ x0, x1, y: (y0 + y1) / 2, day: h });
    else if (w <= 3 && h > 6) doc.push({ x: (x0 + x1) / 2, y0, y1, day: w });
  };
  const duong = (op, dl) => {
    const net0 = [O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(op);
    const to = [O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(op);
    if (!net0 && !to) return;
    const d = dl?.[0];
    if (!d) return;
    let con = [];
    const xong = () => {
      if (con.length > 1) {
        if (net0) for (let i = 1; i < con.length; i++) ke(...con[i - 1], ...con[i], day);
        if (to && !con.cong) {
          const xs = con.map((p) => p[0]);
          const ys = con.map((p) => p[1]);
          hinh(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
        }
      }
      con = [];
    };
    for (let i = 0; i < d.length; ) {
      switch (d[i++]) {
        case 0:
          xong();
          con = [diem(m, d[i++], d[i++])];
          break;
        case 1:
          con.push(diem(m, d[i++], d[i++]));
          break;
        case 2:
          i += 4;
          con.push(diem(m, d[i++], d[i++]));
          con.cong = true;
          break;
        case 3:
          i += 2;
          con.push(diem(m, d[i++], d[i++]));
          con.cong = true;
          break;
        case 4:
          if (con.length) con.push(con[0]);
          break;
        default:
          return;
      }
    }
    xong();
  };
  for (let i = 0; i < ops.fnArray.length; i++) {
    const f = ops.fnArray[i];
    const a = ops.argsArray[i];
    if (f === O.save) chong.push([m, mau, day]);
    else if (f === O.restore) [m, mau, day] = chong.pop() || [m, mau, day];
    else if (f === O.transform) m = nhan(m, a);
    else if (f === O.setLineWidth) day = a[0];
    else if (f === O.paintFormXObjectBegin) {
      chong.push([m, mau, day]);
      if (a[0]) m = nhan(m, a[0]);
    } else if (f === O.paintFormXObjectEnd) [m, mau, day] = chong.pop() || [m, mau, day];
    else if (f === O.setFillRGBColor) mau = typeof a[0] === 'string' ? a[0] : '#' + [...a].slice(0, 3).map((x) => x.toString(16).padStart(2, '0')).join('');
    else if (f === O.constructPath) duong(a[0], a[1]);
    else if (f === O.showText) mauTai.push(mau);
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) {
      const g = [diem(m, 0, 0), diem(m, 1, 0), diem(m, 0, 1), diem(m, 1, 1)];
      const e = { x0: Math.min(...g.map((p) => p[0])), x1: Math.max(...g.map((p) => p[0])), y0: Math.min(...g.map((p) => p[1])), y1: Math.max(...g.map((p) => p[1])) };
      const dt = ((e.x1 - e.x0) * (e.y1 - e.y0)) / (v.width * v.height);
      if (dt > 0.6) anhTo = true;
      if (f !== O.paintImageMaskXObject && e.x1 - e.x0 > 8 && e.y1 - e.y0 > 8) cho.push({ ...e, dt });
      else if (e.y1 - e.y0 <= 3 || e.x1 - e.x0 <= 3) hinh(e.x0, e.y0, e.x1, e.y1);
    }
  }

  // --- chữ ---
  const chu = [];
  let phongLa = 0;
  let tong = 0;
  for (const it of nd.items) {
    if (!it.str) continue;
    const t = pdfjs.Util.transform(v.transform, it.transform);
    const co = Math.hypot(t[2], t[3]);
    if (co < 2 || Math.abs(t[1]) > 0.2 * co) continue; // chữ xoay (đóng dấu chìm) bỏ qua
    const p = layPhong(it.fontName);
    const s = it.str.normalize('NFC').replace(/\u00a0/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\ufffd]/g, '');
    if (!s) continue;
    tong += s.trim().length;
    if (phongCu(p.ten) || /[\ue000-\uf8ff]/.test(s)) phongLa += s.trim().length;
    chu.push({ t: s.replace(/[\uf0b7\uf0a7]/g, '•'), x0: t[4], x1: t[4] + it.width, y: t[5], co: Math.round(co * 2) / 2, dam: p.dam, ng: p.ng, font: p.ten });
  }
  // Chữ một màu thì khỏi ghi; nhiều màu mà số lần vẽ khớp số cụm chữ thì gán theo thứ tự.
  if (new Set(mauTai).size === 1 && mauTai[0] !== '#000000' && !/^#f[0-9a-f]f/i.test(mauTai[0])) chu.forEach((c) => (c.mau = mauTai[0]));

  const anh = [];
  if (layAnh && cho.length && cho.length <= 60) {
    // Cắt ảnh từ trang đã vẽ, nên đúng cả mặt nạ, xoay và hệ màu.
    const ro = await veTrang(trang, 2400);
    const k = ro.width / v.width;
    for (const e of cho) {
      if (e.dt > 0.6 && tong > 60) continue; // nền giấy của bản scan có sẵn lớp chữ
      const [x, y] = [Math.max(0, e.x0 * k), Math.max(0, e.y0 * k)];
      const [w, h] = [Math.min(ro.width, e.x1 * k) - x, Math.min(ro.height, e.y1 * k) - y];
      if (w < 8 || h < 8) continue;
      const coChu = chu.some((q) => q.t.trim() && q.x1 > e.x0 && q.x0 < e.x1 && q.y > e.y0 && q.y - q.co * 0.7 < e.y1);
      if (coChu && e.dt >= 0.25) continue; // hình nền dưới chữ
      const c = taoCanvas(w, h);
      net(c).drawImage(ro, x, y, w, h, 0, 0, c.width, c.height);
      anh.push({ ...e, kieu: 'jpg', byte: new Uint8Array(await (await sangJpeg(c, 0.9)).arrayBuffer()), nen: coChu });
      if (coChu) {
        // ảnh cắt đã dính chữ đè lên trên: bỏ chữ trùng để khỏi hiện hai lần
        const dinh = chu.filter((q) => (q.x0 + q.x1) / 2 > e.x0 && (q.x0 + q.x1) / 2 < e.x1 && q.y - q.co * 0.3 > e.y0 && q.y - q.co * 0.3 < e.y1);
        dinh.forEach((q) => chu.splice(chu.indexOf(q), 1));
      }
    }
  }
  trang.cleanup();
  return { rong: v.width, cao: v.height, chu, ngang, doc, anh, phongLa: tong > 0 && phongLa / tong > 0.2, anhTo, soChu: tong };
}
