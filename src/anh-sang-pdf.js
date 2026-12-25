// Ghép ảnh thành PDF, mỗi ảnh một trang. PDF chỉ chứa ảnh JPEG nên tự ghi, khỏi cần thư viện.
import { LoiCongCu } from './tai-nguyen.js';
import { moAnh, sangJpeg } from './anh.js';

const A4 = [595.28, 841.89];

/** Đọc kích thước, số kênh màu và chiều xoay từ tệp JPEG. */
export function thongTinJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  let xoay = 1;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    const dai = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) xoay = docXoay(b.subarray(i + 10, i + 2 + dai)) || xoay;
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
      return { cao: (b[i + 5] << 8) | b[i + 6], rong: (b[i + 7] << 8) | b[i + 8], kenh: b[i + 9], bit: b[i + 4], xoay };
    }
    i += 2 + dai;
  }
  return null;
}
function docXoay(t) {
  if (t.length < 14) return 0;
  const v = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const le = v.getUint16(0) === 0x4949;
  try {
    const ifd = v.getUint32(4, le);
    for (let k = 0, n = v.getUint16(ifd, le); k < n; k++) {
      const p = ifd + 2 + k * 12;
      if (v.getUint16(p, le) === 0x0112) return v.getUint16(p + 8, le);
    }
  } catch {
    /* EXIF hỏng thì coi như không xoay */
  }
  return 0;
}

/**
 * @param {(Blob|HTMLCanvasElement|OffscreenCanvas)[]} anh
 * @param {{tienDo?: (x: {trang: number, tong: number}) => void}} [tuyChon]
 */
export async function anhSangPdf(anh, { tienDo } = {}) {
  if (!anh.length) throw new LoiCongCu('trong', 'Chưa có ảnh nào.');
  const trang = [];
  for (let i = 0; i < anh.length; i++) {
    tienDo?.({ trang: i + 1, tong: anh.length });
    trang.push(await sangTrang(anh[i]));
  }
  return new Blob([ghiPdf(trang)], { type: 'application/pdf' });
}

async function sangTrang(a) {
  if (a instanceof Blob) {
    const b = new Uint8Array(await a.arrayBuffer());
    const t = thongTinJpeg(b);
    // JPEG thường: giữ nguyên từng byte, không giảm chất lượng.
    if (t && t.xoay === 1 && t.bit === 8 && (t.kenh === 1 || t.kenh === 3) && Math.max(t.rong, t.cao) <= 4200) return { ...t, byte: b };
  }
  const c = await moAnh(a, 3508);
  const b = new Uint8Array(await (await sangJpeg(c, 0.88)).arrayBuffer());
  return { rong: c.width, cao: c.height, kenh: thongTinJpeg(b)?.kenh ?? 3, byte: b };
}

export function ghiPdf(trang) {
  const ma = new TextEncoder();
  const manh = [];
  const viTri = [];
  let dai = 0;
  const ghi = (x) => {
    const b = typeof x === 'string' ? ma.encode(x) : x;
    manh.push(b);
    dai += b.length;
  };
  const doiTuong = (so, than) => {
    viTri[so] = dai;
    ghi(`${so} 0 obj\n`);
    than();
    ghi('\nendobj\n');
  };
  const s = (n) => +n.toFixed(2);
  ghi('%PDF-1.4\n%');
  ghi(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 10]));
  doiTuong(1, () => ghi('<</Type/Catalog/Pages 2 0 R>>'));
  doiTuong(2, () => ghi(`<</Type/Pages/Count ${trang.length}/Kids[${trang.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  trang.forEach((t, i) => {
    const [n, d] = t.rong > t.cao ? [A4[1], A4[0]] : A4;
    const k = Math.min(n / t.rong, d / t.cao);
    const [w, h] = [t.rong * k, t.cao * k];
    const goc = 3 + i * 3;
    doiTuong(goc, () => ghi(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n} ${d}]/Resources<</XObject<</A ${goc + 1} 0 R>>>>/Contents ${goc + 2} 0 R>>`));
    doiTuong(goc + 1, () => {
      ghi(`<</Type/XObject/Subtype/Image/Width ${t.rong}/Height ${t.cao}/ColorSpace/${t.kenh === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode/Length ${t.byte.length}>>\nstream\n`);
      ghi(t.byte);
      ghi('\nendstream');
    });
    const ve = `q ${s(w)} 0 0 ${s(h)} ${s((n - w) / 2)} ${s((d - h) / 2)} cm /A Do Q`;
    doiTuong(goc + 2, () => ghi(`<</Length ${ve.length}>>\nstream\n${ve}\nendstream`));
  });
  const xref = dai;
  const so = 3 + trang.length * 3;
  ghi(`xref\n0 ${so}\n0000000000 65535 f \n`);
  for (let i = 1; i < so; i++) ghi(String(viTri[i]).padStart(10, '0') + ' 00000 n \n');
  ghi(`trailer\n<</Size ${so}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  const ra = new Uint8Array(dai);
  let p = 0;
  for (const m of manh) {
    ra.set(m, p);
    p += m.length;
  }
  return ra;
}
