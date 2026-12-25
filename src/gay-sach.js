// Sách mở: tìm rãnh gáy giữa hai trang để chỉ lấy một trang.
import { mo } from './anh.js';
import { maTran } from './hinh-hoc.js';

const U = 160;
const V = 120;

/**
 * Tìm gáy sách trong tứ giác p (điểm ảnh). Gáy là một vệt tối (hoặc chỗ gãy sáng tối)
 * chạy suốt chiều cao trang, không có chữ nào vắt qua.
 * @returns {{tren: number, duoi: number, ro: number, sangPhai: number, sangTrai: number}} vị trí 0..1 trên cạnh trên và
 *   cạnh dưới; ro là độ rõ (trên 0,45 là có gáy); sangPhai, sangTrai: dời thêm bao nhiêu khi lấy trang phải, trang trái
 */
export function timGay(xam, w, h, p) {
  const m = maTran(p);
  // Bản đồ nhỏ đã nắn: nền (đã lấp chữ) và mực
  const x = new Uint8Array(U * V);
  for (let j = 0; j < V; j++)
    for (let i = 0; i < U; i++) {
      const u = (i + 0.5) / U;
      const v = 0.04 + (0.92 * (j + 0.5)) / V;
      const z = 1 / (m[6] * u + m[7] * v + 1);
      const X = Math.max(0, Math.min(w - 1.001, (m[0] * u + m[1] * v + m[2]) * z));
      const Y = Math.max(0, Math.min(h - 1.001, (m[3] * u + m[4] * v + m[5]) * z));
      const [a, b] = [X | 0, Y | 0];
      const [fx, fy] = [X - a, Y - b];
      const o = b * w + a;
      x[j * U + i] = (xam[o] * (1 - fx) + xam[o + 1] * fx) * (1 - fy) + (xam[o + w] * (1 - fx) + xam[o + w + 1] * fx) * fy;
    }
  // Lấp chữ theo chiều dọc, lấp đường kẻ bảng mảnh theo chiều ngang. Gáy là vệt dọc rộng nên còn lại.
  const nen = mo(quet(quet(quet(quet(x, 4, V, U, Math.max), 4, V, U, Math.min), 1, U, 1, Math.max), 1, U, 1, Math.min), U, V, 1);
  const muc = new Float32Array(U * V);
  let tbMuc = 0;
  for (let i = 0; i < x.length; i++) tbMuc += muc[i] = Math.max(0, (nen[i] - x[i]) / Math.max(20, nen[i]) - 0.03);
  tbMuc /= x.length;
  // Độ lõm tại từng điểm: thấp hơn cả hai bên bao nhiêu phần
  const lom = new Float32Array(U * V);
  const R = 12;
  for (let j = 0; j < V; j++)
    for (let i = 3; i < U - 3; i++) {
      const o = j * U + i;
      let tr = 0;
      let ph = 0;
      for (let d = 2; d <= R; d++) {
        if (i - d >= 0) tr = Math.max(tr, nen[o - d]);
        if (i + d < U) ph = Math.max(ph, nen[o + d]);
      }
      const b = Math.min(tr, ph);
      lom[o] = Math.max(0, Math.min(0.3, (b - nen[o]) / Math.max(20, b)));
    }
  let tot = null;
  // Dò thô trước (cách 2), rồi dò kỹ quanh chỗ tốt nhất.
  const thu = (a, b) => {
    let s = 0;
    let phu = 0;
    let cat = 0;
    for (let j = 0; j < V; j++) {
      const i = Math.round(a + ((b - a) * j) / (V - 1));
      const l = Math.max(lom[j * U + i], lom[j * U + i - 1], lom[j * U + i + 1]);
      s += l;
      phu += l > 0.035;
      cat += Math.min(muc[j * U + i], 0.3);
    }
    s /= V;
    phu /= V;
    cat /= V * (tbMuc + 0.004);
    const ro = Math.min(1, s / 0.12) * phu * (1 - Math.min(1, cat * 0.6)) - 0.004 * Math.abs(a - b);
    if (!tot || ro > tot.ro) tot = { ro, a, b };
  };
  for (let a = 5; a < U - 5; a += 2) for (let b = Math.max(5, a - 16); b <= Math.min(U - 6, a + 16); b += 2) thu(a, b);
  const { a: a0, b: b0 } = tot;
  for (let a = Math.max(5, a0 - 1); a <= Math.min(U - 6, a0 + 1); a++) for (let b = Math.max(5, b0 - 1); b <= Math.min(U - 6, b0 + 1); b++) thu(a, b);

  // Đáy vệt tối hay lệch sang trang bên. Dời về phía trang cần lấy tới chỗ giấy bắt đầu sáng lại.
  const doi = (phia) => {
    const ds = [];
    for (let j = 0; j < V; j++) {
      const i = Math.round(tot.a + ((tot.b - tot.a) * j) / (V - 1));
      const o = j * U + i;
      let cao = nen[o];
      for (let d = 1; d <= R; d++) if (i + d * phia >= 0 && i + d * phia < U) cao = Math.max(cao, nen[o + d * phia]);
      const moc = nen[o] + 0.3 * (cao - nen[o]);
      let d = 0;
      while (d < R && muc[o + d * phia] < 0.12 && i + d * phia > 0 && i + d * phia < U - 1 && nen[o + d * phia] < moc) d++;
      ds.push(d);
    }
    ds.sort((x, y) => x - y);
    return (ds[V >> 1] * phia) / U;
  };
  return { ro: tot.ro, tren: (tot.a + 0.5) / U, duoi: (tot.b + 0.5) / U, sangPhai: doi(1), sangTrai: doi(-1) };
}
/** Lấy lớn nhất hoặc nhỏ nhất trong r điểm hai phía; dai, buoc: chiều cần quét (V, U là dọc; U, 1 là ngang). */
function quet(x, r, dai, buoc, ham) {
  const ra = new Uint8Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const k = buoc === 1 ? i % U : (i / U) | 0;
    let v = x[i];
    for (let d = Math.max(-r, -k); d <= Math.min(r, dai - 1 - k); d++) v = ham(v, x[i + d * buoc]);
    ra[i] = v;
  }
  return ra;
}
