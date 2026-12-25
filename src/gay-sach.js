// Sách mở: tìm rãnh gáy giữa hai trang để chỉ lấy một trang.
import { mo } from './anh.js';
import { maTran } from './hinh-hoc.js';

const U = 160;
const V = 120;

/**
 * Tìm gáy sách trong tứ giác p (điểm ảnh). Gáy là đường chạy suốt chiều cao trang, không có chữ nào vắt qua:
 * thường là một vệt tối; với bac = true thì tìm chỗ sáng tối gãy bậc giữa hai trang.
 * @param {(x:number,y:number)=>boolean} [trong] chỉ xét những điểm thoả hàm này
 * @returns {{tren: number, duoi: number, ro: number, sangPhai: number, sangTrai: number}} vị trí 0..1 trên cạnh trên và
 *   cạnh dưới; ro là độ rõ (trên 0,45 là có gáy); sangPhai, sangTrai: dời thêm bao nhiêu khi lấy trang phải, trang trái
 */
export function timGay(xam, w, h, p, { bac = false, trong = null } = {}) {
  const m = maTran(p);
  // Bản đồ nhỏ đã nắn: nền (đã lấp chữ) và mực
  const x = new Uint8Array(U * V);
  const co = new Uint8Array(U * V); // ô nằm trong ảnh
  for (let j = 0; j < V; j++)
    for (let i = 0; i < U; i++) {
      const u = (i + 0.5) / U;
      const v = 0.04 + (0.92 * (j + 0.5)) / V;
      const z = 1 / (m[6] * u + m[7] * v + 1);
      const X0 = (m[0] * u + m[1] * v + m[2]) * z;
      const Y0 = (m[3] * u + m[4] * v + m[5]) * z;
      co[j * U + i] = X0 > -1 && Y0 > -1 && X0 < w && Y0 < h && (!trong || trong(X0, Y0)) ? 1 : 0;
      const X = Math.max(0, Math.min(w - 1.001, X0));
      const Y = Math.max(0, Math.min(h - 1.001, Y0));
      const [a, b] = [X | 0, Y | 0];
      const [fx, fy] = [X - a, Y - b];
      const o = b * w + a;
      x[j * U + i] = (xam[o] * (1 - fx) + xam[o + 1] * fx) * (1 - fy) + (xam[o + w] * (1 - fx) + xam[o + w + 1] * fx) * fy;
    }
  // Lấp chữ theo chiều dọc, lấp đường kẻ bảng mảnh theo chiều ngang. Gáy là vệt dọc rộng nên còn lại.
  const nen = mo(quet(quet(quet(quet(x, 4, V, U, Math.max), 4, V, U, Math.min), 1, U, 1, Math.max), 1, U, 1, Math.min), U, V, 1);
  const muc = new Float32Array(U * V);
  let tbMuc = 0;
  let soO = 0;
  for (let i = 0; i < x.length; i++) if (co[i]) soO++, (tbMuc += muc[i] = Math.max(0, (nen[i] - x[i]) / Math.max(20, nen[i]) - 0.03));
  tbMuc /= soO || 1;
  const R = 12;
  // Dấu hiệu gáy tại từng điểm: lõm xuống so với cả hai bên, hoặc chênh nhau giữa hai bên (có dấu)
  const lom = new Float32Array(U * V);
  for (let j = 0; j < V; j++)
    for (let i = 3; i < U - 3; i++) {
      const o = j * U + i;
      if (!co[o]) continue;
      if (bac) {
        if (i < 5 || i > U - 6 || !co[o - 4] || !co[o + 4]) continue;
        const [a, b] = [(nen[o - 2] + nen[o - 3]) / 2, (nen[o + 2] + nen[o + 3]) / 2];
        // Trừ phần sáng tối chuyển dần hai bên, chỉ giữ chỗ gãy đột ngột.
        const dan = ((i >= 11 && co[o - 11] ? nen[o - 8] - nen[o - 3] : 0) + (i < U - 11 && co[o + 11] ? nen[o + 3] - nen[o + 8] : 0)) / 2;
        const l = (a - b - dan) / Math.max(20, a, b);
        if (Math.min(a, b) > 0.55 * Math.max(a, b)) lom[o] = Math.max(-0.3, Math.min(0.3, l));
        continue;
      }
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
    let [s, phu, phu2, cat, n] = [0, 0, 0, 0, 0];
    for (let j = 0; j < V; j++) {
      const i = Math.round(a + ((b - a) * j) / (V - 1));
      const o = j * U + i;
      if (!co[o]) continue;
      n++;
      if (bac) {
        const l = lom[o];
        s += l;
        phu += l > 0.03;
        phu2 += l < -0.03;
      } else {
        const l = Math.max(lom[o], lom[o - 1], lom[o + 1]);
        s += l;
        phu += l > 0.035;
      }
      cat += Math.min(muc[o], 0.3);
    }
    if (n < 0.5 * V) return;
    s = Math.abs(s) / n;
    phu = Math.max(phu, phu2) / n;
    cat /= n * (tbMuc + 0.004);
    let ro = Math.min(1, s / (bac ? 0.08 : 0.12)) * phu * (1 - Math.min(1, cat * 1.1)) - 0.004 * Math.abs(a - b);
    if (bac && cat > 0.4) ro = 0; // có chữ vắt qua: là bóng đổ
    if (!tot || ro > tot.ro) tot = { ro, a, b };
  };
  const nga = bac ? 26 : 16;
  for (let a = 5; a < U - 5; a += 2) for (let b = Math.max(5, a - nga); b <= Math.min(U - 6, a + nga); b += 2) thu(a, b);
  if (!tot) return { ro: 0, tren: 0, duoi: 0, sangPhai: 0, sangTrai: 0 };
  const { a: a0, b: b0 } = tot;
  for (let a = Math.max(5, a0 - 1); a <= Math.min(U - 6, a0 + 1); a++) for (let b = Math.max(5, b0 - 1); b <= Math.min(U - 6, b0 + 1); b++) thu(a, b);
  if (bac) return { ro: tot.ro, tren: (tot.a + 0.5) / U, duoi: (tot.b + 0.5) / U, sangPhai: 0.5 / U, sangTrai: -0.5 / U };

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
