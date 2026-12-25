// Word -> PDF bằng LibreOffice biên dịch sang WebAssembly, chạy trong Web Worker.
import { duongTep, taiTep, LoiCongCu } from './tai-nguyen.js';

export const TEP_LIBREOFFICE = ['soffice.wasm', 'soffice.data'];
const NGHI = 90_000; // không dùng nữa thì trả lại bộ nhớ sau 90 giây
// LibreOffice bản WebAssembly thỉnh thoảng tự khoá chết khi máy bận. Quá hạn thì mở lại từ đầu;
// hạn sau dài hơn hạn trước, để máy chậm và tệp nặng vẫn có đủ thời gian.
const HAN_MO = [20_000, 45_000, 90_000];
const HAN_CHUYEN = [25_000, 90_000, 240_000];
const HAN_THEM_MOI_MB = 15_000;
class QuaHan extends Error {}

let may = null; // Promise<{goi, tat}>
let henTat;
let hangDoi = Promise.resolve();

async function moMay(tienDo) {
  if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    throw new LoiCongCu('khong-ho-tro', 'Trình duyệt này không chạy được bộ chuyển Word sang PDF. Mở trang bằng Chrome, Edge, Firefox hoặc Safari bản mới.');
  }
  tienDo?.({ buoc: 'tai', phan: 0 });
  const [wasm, data] = await taiTep(TEP_LIBREOFFICE, (p) => tienDo?.({ buoc: 'tai', phan: p }));
  tienDo?.({ buoc: 'mo', phan: 1 });
  for (let lan = 0; ; lan++) {
    try {
      return await khoiDong(wasm, data, HAN_MO[lan]);
    } catch (e) {
      if (e instanceof QuaHan && lan + 1 < HAN_MO.length) continue;
      throw new LoiCongCu('thieu-bo-nho', 'Máy này không đủ bộ nhớ để chuyển Word sang PDF. Hãy mở trang trên máy tính.', e);
    }
  }
}

async function khoiDong(wasm, data, han) {
  const urls = [URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })), URL.createObjectURL(data)];
  const w = new Worker(await duongTep('soffice.dieu-khien.js'));
  const cho = new Map();
  let so = 0;
  const tat = (loi) => {
    w.terminate();
    urls.forEach((u) => URL.revokeObjectURL(u));
    for (const c of cho.values()) c.hong(loi || new Error('đã tắt'));
    cho.clear();
    may = null;
  };
  w.onmessage = ({ data: d }) => {
    if (d.type === 'result' || d.type === 'ready') {
      cho.get(d.id)?.xong(d.data);
      cho.delete(d.id);
    } else if (d.type === 'error') {
      cho.get(d.id)?.hong(new Error(d.error));
      cho.delete(d.id);
    }
  };
  w.onerror = (e) => tat(new Error(e.message || 'worker'));
  const goi = (type, them, han) =>
    new Promise((xong, hong) => {
      const id = ++so;
      const hen = setTimeout(() => tat(new QuaHan('quá lâu')), han);
      cho.set(id, { xong: (x) => (clearTimeout(hen), xong(x)), hong: (e) => (clearTimeout(hen), hong(e)) });
      w.postMessage({ type, id, ...them });
    });
  try {
    await goi(
      'init',
      {
        sofficeJs: await duongTep('soffice.js'),
        sofficeWasm: urls[0],
        sofficeData: urls[1],
        sofficeWorkerJs: await duongTep('soffice.worker.js'),
      },
      han,
    );
  } catch (e) {
    tat(e);
    throw e;
  }
  return { goi, tat };
}

/** Nạp sẵn LibreOffice để lần chuyển đầu đỡ chờ. */
export function napWordSangPdf(tienDo) {
  may ??= moMay(tienDo).catch((e) => {
    may = null;
    throw e;
  });
  return may;
}

/**
 * @param {Blob} tep tệp .doc hoặc .docx
 * @param {{ten?: string, tienDo?: (x: {buoc: 'tai'|'mo'|'chuyen', phan: number}) => void}} [tuyChon]
 * @returns {Promise<Blob>}
 */
export function wordSangPdf(tep, { ten = tep.name || 'tai-lieu.docx', tienDo } = {}) {
  const viec = hangDoi.then(async () => {
    clearTimeout(henTat);
    const byte = new Uint8Array(await tep.arrayBuffer());
    const duoi = kieuWord(byte, ten);
    try {
      for (let lan = 0; ; lan++) {
        const m = await napWordSangPdf(tienDo);
        tienDo?.({ buoc: 'chuyen', phan: 1 });
        try {
          const ra = await m.goi('convert', { inputData: byte, inputExt: duoi, outputFormat: 'pdf' }, HAN_CHUYEN[lan] + (byte.length / 1048576) * HAN_THEM_MOI_MB);
          return new Blob([new Uint8Array(ra)], { type: 'application/pdf' });
        } catch (e) {
          // Lỗi trong LibreOffice có thể để lại trạng thái hỏng, nên mở lại từ đầu cho tệp sau.
          m.tat(e);
          if (e instanceof QuaHan && lan + 1 < HAN_CHUYEN.length) continue;
          if (/password/i.test(e.message)) throw new LoiCongCu('mat-khau', 'File Word đang đặt mật khẩu. Gỡ mật khẩu rồi thử lại.', e);
          throw new LoiCongCu('chuyen', 'Không chuyển được file này. File có thể bị hỏng hoặc quá nặng.', e);
        }
      }
    } finally {
      henTat = setTimeout(() => may?.then((x) => x.tat()).catch(() => {}), NGHI);
    }
  });
  hangDoi = viec.catch(() => {});
  return viec;
}

/** Nhìn vào nội dung thay vì tin đuôi tệp. */
export function kieuWord(b, ten = '') {
  const zip = b[0] === 0x50 && b[1] === 0x4b;
  const ole = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  const rtf = b[0] === 0x7b && b[1] === 0x5c && b[2] === 0x72;
  if (zip) return 'docx';
  if (rtf) return 'rtf';
  if (ole) {
    // .docx đặt mật khẩu cũng nằm trong vỏ OLE, có luồng tên EncryptedPackage.
    const s = new TextDecoder('utf-16le').decode(b.subarray(0, Math.min(b.length & ~1, 1 << 20)));
    if (s.includes('EncryptedPackage')) throw new LoiCongCu('mat-khau', 'File Word đang đặt mật khẩu. Gỡ mật khẩu rồi thử lại.');
    return 'doc';
  }
  throw new LoiCongCu('sai-loai', `“${ten}” không phải file Word.`);
}
