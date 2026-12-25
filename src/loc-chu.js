// Lọc bỏ thứ máy "đọc" ra từ tranh ảnh, hình vẽ, vết bẩn.
import { laAmTiet, tachLoi } from './soat-dau.js';

const KY_HIEU = /[^\p{L}\p{N}\s.,:;()\-–"'“”‘’/%]/gu;

/** Một từ có đáng tin là chữ thật không. */
export function laChuThat(t, tin, td) {
  const s = tachLoi(t)[1];
  if (!s) return false;
  if (/^\p{L}+$/u.test(s)) return (s.length >= 2 && tin >= 60 && laAmTiet(td, s)) || (s.length >= 4 && tin >= 55) || (s.length >= 2 && tin >= 85);
  if (/^[\d.,/:%-]+$/.test(s) && !s.includes('//')) return tin >= (s.length > 1 ? 65 : 88);
  return s.length >= 4 && tin >= 60 && (s.match(/[\p{L}\p{N}]/gu) || []).length >= 0.7 * s.length;
}

/**
 * Dòng này có phải văn bản không.
 * @param {{t: string, tin: number}[]} tu các từ trong dòng
 * @param {boolean} trongTranh dòng nằm trong vùng tranh ảnh: phải chắc hơn mới giữ
 */
export function laVanBan(tu, td, trongTranh) {
  let [tong, that, soThat, tin, la] = [0, 0, 0, 0, 0]; // soThat chỉ đếm từ có chữ cái: vân ảnh hay bị đọc thành số
  for (const w of tu) {
    const n = w.t.length;
    tong += n;
    tin += n * w.tin;
    la += (w.t.match(KY_HIEU) || []).length + (w.t.match(/\/{2,}/g) || []).join('').length;
    if (laChuThat(w.t, w.tin, td)) (that += n), (soThat += /\p{L}/u.test(w.t));
  }
  if (!tong) return false;
  tin /= tong;
  that /= tong;
  if (trongTranh) return that >= 0.7 && soThat >= 2 && tin >= 70;
  if (la > 0.4 * tong && tin < 85) return false;
  if (that >= 0.25) return true;
  const ngan = tong / tu.length <= 2.5; // toàn mẩu vụn
  return tin >= (ngan ? 75 : 22);
}
