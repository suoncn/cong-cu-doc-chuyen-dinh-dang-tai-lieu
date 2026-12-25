// Xử lý ảnh chụp giấy: dò mép, nắn phẳng, dọn sạch. Việc nặng chạy ở luồng riêng (tho-anh.js).
import { net, sangXam, taoCanvas } from './anh.js';
import { CO_DO } from './nhan-mep.js';

let tho; // undefined: chưa mở; null: máy không mở được, làm ngay ở luồng chính
let soMa = 0;
const cho = new Map();

function hongTho(e) {
  console.warn('Không dùng được luồng riêng', e);
  tho = null;
  for (const c of cho.values()) c.lamLai();
  cho.clear();
}
async function lam(viec, thamSo, chuyen = []) {
  const taiCho = async () => (await import('./viec-anh.js')).viecAnh[viec](...thamSo);
  if (tho === undefined) {
    try {
      tho = new Worker(new URL('./tho-anh.js', import.meta.url), { type: 'module' });
      tho.onmessage = ({ data }) => {
        const c = cho.get(data.ma);
        cho.delete(data.ma);
        if (data.loi) c?.hong(new Error(data.loi));
        else c?.xong(data.kq);
      };
      tho.onerror = hongTho;
    } catch (e) {
      hongTho(e);
    }
  }
  if (!tho) return taiCho();
  return new Promise((xong, hong) => {
    const ma = ++soMa;
    // Dữ liệu ảnh được chép sang chứ không chuyển hẳn khi luồng riêng chưa chắc chạy, để còn làm lại được.
    cho.set(ma, { xong, hong, lamLai: () => taiCho().then(xong, hong) });
    tho.postMessage({ ma, viec, thamSo }, tho.daChay ? chuyen : []);
    if (!tho.daChay) {
      const c = cho.get(ma);
      c.xong = (k) => (tho && (tho.daChay = true), xong(k));
    }
  });
}

/**
 * Dò trang giấy trong video, ảnh hoặc canvas. Sách mở thì chỉ lấy trang ở giữa khung.
 * @returns {Promise<{goc: {x:number,y:number}[], diem: number, gay: boolean} | null>}
 */
export async function timMepTuNguon(nguon, dem) {
  const w0 = nguon.videoWidth || nguon.naturalWidth || nguon.width;
  const h0 = nguon.videoHeight || nguon.naturalHeight || nguon.height;
  if (!w0 || !h0) return null;
  const k = CO_DO / Math.max(w0, h0);
  const c = dem || taoCanvas(1, 1);
  const [w, h] = [Math.round(w0 * k), Math.round(h0 * k)];
  if (c.width !== w || c.height !== h) (c.width = w), (c.height = h);
  const g = net(c);
  g.imageSmoothingQuality = 'medium';
  g.drawImage(nguon, 0, 0, w, h);
  return lam('timMep', [sangXam(g.getImageData(0, 0, w, h).data), w, h]);
}

/**
 * Tìm trang giấy trên ảnh đã chụp: như timMepTuNguon, rồi soát lại trên ảnh lớn để mép không cắt vào chữ.
 * Chậm hơn nên chỉ dùng lúc chụp, không dùng cho từng khung hình camera.
 */
export async function timTrang(c) {
  const m = await timMepTuNguon(c);
  if (!m) return null;
  const d = net(c).getImageData(0, 0, c.width, c.height).data;
  return { ...m, goc: await lam('noiMep', [d, c.width, c.height, { goc: m.goc }], [d.buffer]) };
}

/**
 * Cắt trang theo bốn góc, làm phẳng chỗ cong, xoá vật lạ ở mép, khử bóng khử nhiễu và làm rõ chữ.
 * @param {HTMLCanvasElement} c ảnh chụp
 * @param {{x:number,y:number}[]} goc bốn góc, toạ độ 0..1
 * @param {{toiDa?: number, xoaVat?: boolean, chiKhiCong?: boolean, tiLe?: number}} [tuyChon]
 *   toiDa: cạnh dài tối đa; xoaVat: false thì giữ cả ngón tay, vật che
 * @returns {Promise<{canvas: HTMLCanvasElement, coVat: boolean} | null>} coVat: có vật lạ dính ở mép trang
 */
export async function xuLyTrang(c, goc, tuyChon = {}) {
  const d = net(c).getImageData(0, 0, c.width, c.height).data;
  const r = await lam('xuLyMang', [d, c.width, c.height, goc, tuyChon], [d.buffer]);
  if (!r) return null;
  const canvas = taoCanvas(r.W, r.H);
  net(canvas).putImageData(new ImageData(r.data, r.W, r.H), 0, 0);
  return { canvas, coVat: r.coVat };
}

const CA_KHUNG = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
/**
 * Ảnh có sẵn, chưa biết là ảnh chụp hay ảnh đã sạch: thấy rõ tờ giấy, gáy sách hoặc dòng chữ cong thì xử lý,
 * không thì trả lại nguyên vẹn, vì cắt nhầm tệ hơn để nguyên.
 */
export async function donAnh(c) {
  const m = await timTrang(c);
  if (m && (m.diem >= 0.87 || (m.gay && m.diem >= 0.55))) {
    const g = m.goc;
    let dt = 0;
    for (let i = 0; i < 4; i++) dt += g[i].x * g[(i + 1) % 4].y - g[(i + 1) % 4].x * g[i].y;
    dt = Math.abs(dt) / 2;
    if (dt > 0.25 && dt < 0.97) return (await xuLyTrang(c, g)).canvas;
  }
  return (await xuLyTrang(c, CA_KHUNG, { chiKhiCong: true, tiLe: c.width / c.height }))?.canvas || c;
}
