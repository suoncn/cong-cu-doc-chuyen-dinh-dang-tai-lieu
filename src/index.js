export { datGoc, daTaiSan, dungLuong, LoiCongCu } from './tai-nguyen.js';
export { napWordSangPdf, TEP_LIBREOFFICE, wordSangPdf } from './word-sang-pdf.js';
export { anhSangPdf } from './anh-sang-pdf.js';
export { moAnh, sangJpeg } from './anh.js';
export { apDungHoc, chonGop, dsDaHoc, gopKho, hocChu, quenChu, taoKho } from './hoc-chu.js';
export { GOC_MAC_DINH, xoay90 } from './nhan-mep.js';
export { napTuDien } from './soat-dau.js';
export { donAnh, timMepTuNguon, timTrang, xuLyTrang } from './scan.js';

// Các phần dưới kéo theo thư viện lớn, chỉ nạp khi dùng tới.
export const pdfSangWord = async (...a) => (await import('./pdf-sang-word.js')).pdfSangWord(...a);
export const docAnh = async (...a) => (await import('./doc-chu.js')).docAnh(...a);
/** Cắt thêm một hình người dùng khoanh trên trang. */
export const catHinh = async (...a) => (await import('./doc-chu.js')).catHinh(...a);
export const napDocChu = async () => {
  await (await import('./doc-chu.js')).napDocChu();
};
/** Ghi kết quả đọc chữ (đã soát) thành tệp Word. @param {any[]} cacTrang kết quả của docAnh */
export const chuSangWord = async (cacTrang) => {
  const [{ sangTrang }, { xuatWord }] = await Promise.all([import('./doc-chu.js'), import('./xuat-word.js')]);
  return xuatWord(await Promise.all(cacTrang.map(sangTrang)));
};
