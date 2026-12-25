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
 * @param {{tienDo?: (x: {trang: number, tong: number}) => void, chu?: any[]}} [tuyChon]
 *   chu: kết quả docAnh của từng trang, để đặt lớp chữ ẩn; PDF nhìn như cũ nhưng tìm và chép chữ được
 */
export async function anhSangPdf(anh, { tienDo, chu } = {}) {
  if (!anh.length) throw new LoiCongCu('trong', 'Chưa có ảnh nào.');
  const trang = [];
  for (let i = 0; i < anh.length; i++) {
    tienDo?.({ trang: i + 1, tong: anh.length });
    trang.push({ ...(await sangTrang(anh[i])), chu: chu?.[i] });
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

/**
 * Phông rỗng cho lớp chữ ẩn: mỗi chữ cái một mã, kèm bảng cho biết mã đó là chữ gì.
 * Mỗi phông chứa tối đa 200 chữ cái khác nhau.
 */
function lapPhong(trang) {
  const ma = new Map();
  for (const t of trang) for (const w of t.chu?.tu || []) for (const c of w.t.normalize('NFC') + ' ') if (!ma.has(c)) ma.set(c, ma.size);
  return ma;
}
const MOI_PHONG = 200;
const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');
const utf16 = (c) => Array.from({ length: c.length }, (_, i) => hex(c.charCodeAt(i), 4)).join('');

/** Lệnh vẽ chữ ẩn (chế độ 3) đúng vị trí từng từ. k, lx, ly: tỉ lệ và lề của ảnh trên trang PDF */
function veChu(kq, w, h, lx, ly, ma) {
  const [kx, ky] = [w / kq.rong, h / kq.cao];
  const s = (n) => +n.toFixed(2);
  let ra = 'BT 3 Tr';
  for (const t of kq.tu) {
    const chu = t.t.normalize('NFC').trim();
    if (!chu) continue;
    const co = Math.max(1, t.co * ky);
    const cs = [...chu + ' '];
    // phông rỗng có mọi chữ rộng nửa cỡ chữ; kéo giãn cho khớp bề ngang thật
    const gian = ((t.x1 - t.x0) * kx) / (0.5 * co * (cs.length - 1));
    ra += `\n${s(100 * gian)} Tz 1 0 0 1 ${s(lx + t.x0 * kx)} ${s(ly + h - t.y * ky)} Tm`;
    let phong = -1;
    let dem = '';
    const xa = () => dem && (ra += ` /F${phong} ${s(co)} Tf <${dem}> Tj`);
    for (const c of cs) {
      const m = ma.get(c);
      const p = Math.floor(m / MOI_PHONG);
      if (p !== phong) xa(), (dem = ''), (phong = p);
      dem += hex((m % MOI_PHONG) + 1, 2);
    }
    xa();
  }
  return ra + '\nET';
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
  const bangMa = lapPhong(trang);
  const soPhong = Math.ceil(bangMa.size / MOI_PHONG);
  const dauPhong = 3 + trang.length * 3;
  const taiNguyenChu = soPhong ? `/Font<<${Array.from({ length: soPhong }, (_, p) => `/F${p} ${dauPhong + p * 3} 0 R`).join('')}>>` : '';
  trang.forEach((t, i) => {
    const [n, d] = t.rong > t.cao ? [A4[1], A4[0]] : A4;
    const k = Math.min(n / t.rong, d / t.cao);
    const [w, h] = [t.rong * k, t.cao * k];
    const goc = 3 + i * 3;
    doiTuong(goc, () => ghi(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n} ${d}]/Resources<</XObject<</A ${goc + 1} 0 R>>${taiNguyenChu}>>/Contents ${goc + 2} 0 R>>`));
    doiTuong(goc + 1, () => {
      ghi(`<</Type/XObject/Subtype/Image/Width ${t.rong}/Height ${t.cao}/ColorSpace/${t.kenh === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode/Length ${t.byte.length}>>\nstream\n`);
      ghi(t.byte);
      ghi('\nendstream');
    });
    const ve = `q ${s(w)} 0 0 ${s(h)} ${s((n - w) / 2)} ${s((d - h) / 2)} cm /A Do Q${t.chu ? '\n' + veChu(t.chu, w, h, (n - w) / 2, (d - h) / 2, bangMa) : ''}`;
    doiTuong(goc + 2, () => ghi(`<</Length ${ve.length}>>\nstream\n${ve}\nendstream`));
  });
  const cacChu = [...bangMa.keys()];
  for (let p = 0; p < soPhong; p++) {
    const cs = cacChu.slice(p * MOI_PHONG, (p + 1) * MOI_PHONG);
    const g = dauPhong + p * 3;
    doiTuong(g, () =>
      ghi(
        `<</Type/Font/Subtype/Type3/FontBBox[0 0 500 1000]/FontMatrix[.001 0 0 .001 0 0]/CharProcs<</a ${g + 1} 0 R>>/Encoding<</Type/Encoding/Differences[1${'/a'.repeat(cs.length)}]>>/FirstChar 1/LastChar ${cs.length}/Widths[${'500 '.repeat(cs.length)}]/Resources<<>>/ToUnicode ${g + 2} 0 R>>`,
      ),
    );
    doiTuong(g + 1, () => ghi('<</Length 8>>\nstream\n500 0 d0\nendstream'));
    let muc = '';
    for (let i = 0; i < cs.length; i += 100) {
      const k = cs.slice(i, i + 100);
      muc += `${k.length} beginbfchar\n${k.map((c, j) => `<${hex(i + j + 1, 2)}> <${utf16(c)}>`).join('\n')}\nendbfchar\n`;
    }
    const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n/CMapName /X def /CMapType 2 def\n1 begincodespacerange <00> <FF> endcodespacerange\n${muc}endcmap CMapName currentdict /CMap defineresource pop end end`;
    doiTuong(g + 2, () => ghi(`<</Length ${cmap.length}>>\nstream\n${cmap}\nendstream`));
  }
  const xref = dai;
  const so = dauPhong + soPhong * 3;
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
