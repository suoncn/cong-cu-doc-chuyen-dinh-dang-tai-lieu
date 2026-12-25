// PDF -> Word. PDF có sẵn chữ thì dựng thẳng; PDF dạng ảnh thì trả về ảnh trang để đọc chữ và soát.
import { docTrang, moPdf, veTrang } from './doc-pdf.js';
import { LoiCongCu } from './tai-nguyen.js';
import { xuatWord } from './xuat-word.js';

export const TRANG_ANH_TOI_DA = 30;

/**
 * @param {Blob} tep
 * @param {{tienDo?: (x: {trang: number, tong: number}) => void}} [tuyChon]
 * @returns {Promise<{kieu: 'word', tep: Blob, soTrang: number} | {kieu: 'can-doc-chu', soTrang: number, layTrang: (i: number) => Promise<HTMLCanvasElement>, dong: () => void}>}
 */
export async function pdfSangWord(tep, { tienDo } = {}) {
  const pdf = await moPdf(tep);
  const cac = [];
  let soChu = 0;
  let la = 0;
  let trangAnh = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    tienDo?.({ trang: i, tong: pdf.numPages });
    const t = await docTrang(await pdf.getPage(i));
    cac.push(t);
    soChu += t.soChu;
    if (t.phongLa) la++;
    if (t.anhTo && t.soChu < 25) trangAnh++;
  }
  // Phần lớn là ảnh chụp, hoặc chữ lưu bằng bảng mã cũ (VNI, .VnTime): phải đọc từ hình.
  if (soChu < 15 * pdf.numPages || trangAnh > pdf.numPages / 2 || la > cac.length / 3) {
    if (pdf.numPages > TRANG_ANH_TOI_DA) {
      pdf.loadingTask.destroy();
      throw new LoiCongCu('qua-dai', `File scan này có ${cac.length} trang. Mỗi lần chỉ đọc chữ được ${TRANG_ANH_TOI_DA} trang, bạn tách nhỏ file ra nhé.`);
    }
    return { kieu: 'can-doc-chu', soTrang: pdf.numPages, layTrang: async (i) => veTrang(await pdf.getPage(i + 1)), dong: () => pdf.loadingTask.destroy() };
  }
  const ra = await xuatWord(cac);
  pdf.loadingTask.destroy();
  return { kieu: 'word', tep: ra, soTrang: cac.length };
}
