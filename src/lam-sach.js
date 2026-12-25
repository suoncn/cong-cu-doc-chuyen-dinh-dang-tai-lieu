// Dọn trang đã nắn phẳng: phân biệt giấy với thứ không phải giấy (ngón tay, góc áo, mặt bàn, tranh ảnh),
// khử bóng, khử nhiễu và làm rõ chữ. Chỉ dùng mảng số để chạy được trong luồng riêng.
import { khuBong, mo, tachMuc, timKe } from './anh.js';
import { mangLien } from './lam-phang.js';

const O = 8; // cạnh ô vuông khi xét giấy

/**
 * Chia trang thành ô, tìm ô nào là giấy bằng cách loang từ vùng giấy chắc chắn:
 * bóng đổ đổi sáng từ từ thì loang qua được, mép ngón tay hay mép ảnh thì chặn lại.
 */
export function xetGiay(d, W, H) {
  const A = Math.ceil(W / O);
  const B = Math.ceil(H / O);
  const n = A * B;
  const mau = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const sang = new Float32Array(n);
  const toi = new Float32Array(n);
  const trong = new Uint8Array(n); // ô nằm ngoài ảnh gốc
  const dem = new Uint16Array(256);
  for (let b = 0; b < B; b++)
    for (let a = 0; a < A; a++) {
      const i = b * A + a;
      const [x1, y1] = [Math.min(W, (a + 1) * O), Math.min(H, (b + 1) * O)];
      dem.fill(0);
      let so = 0;
      let ngoai = 0;
      for (let y = b * O; y < y1; y++)
        for (let x = a * O, o = (y * W + x) * 4; x < x1; x++, o += 4) {
          if (!d[o + 3]) ngoai++;
          dem[(d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8]++;
          so++;
        }
      trong[i] = ngoai > so / 2 ? 1 : 0;
      let v = 255;
      for (let t = 0; v > 0; v--) if ((t += dem[v]) >= so * 0.35) break; // 35% điểm sáng nhất: nền, không phải chữ
      let u = 0;
      for (let t = 0; u < 255; u++) if ((t += dem[u]) >= so * 0.08) break;
      let [r, g, c, k] = [0, 0, 0, 0];
      for (let y = b * O; y < y1; y++)
        for (let x = a * O, o = (y * W + x) * 4; x < x1; x++, o += 4)
          if ((d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8 >= v) (r += d[o]), (g += d[o + 1]), (c += d[o + 2]), k++;
      mau[0][i] = r / k;
      mau[1][i] = g / k;
      mau[2][i] = c / k;
      sang[i] = (r * 0.3 + g * 0.59 + c * 0.11) / k;
      toi[i] = u;
    }
  // Chữ to, nét đậm có thể lấp kín cả ô: lấy nền từ ô bên cạnh.
  const nenO = lonNhat(sang, A, B, 1);
  const am = (i) => {
    const s = mau[0][i] + mau[1][i] + mau[2][i] + 6;
    return [(mau[0][i] + 2) / s, (mau[2][i] + 2) / s];
  };
  // Màu giấy: trung vị của nửa sáng hơn ở phần giữa trang
  const giua = [];
  for (let b = Math.floor(B * 0.08); b < B * 0.92; b++) for (let a = Math.floor(A * 0.08); a < A * 0.92; a++) if (!trong[b * A + a]) giua.push(b * A + a);
  const tv = (ds) => ds.sort((x, y) => x - y)[ds.length >> 1] ?? 0;
  const moc = tv(giua.map((i) => sang[i]));
  const hat = giua.filter((i) => sang[i] >= moc);
  const do0 = tv(hat.map((i) => am(i)[0]));
  const lam0 = tv(hat.map((i) => am(i)[1]));
  // Ánh sáng càng yếu thì màu đo càng kém tin
  const lechMau = (i) => {
    const [r, l] = am(i);
    return Math.hypot(r - do0, l - lam0);
  };
  const choPhep = 0.045 + 0.9 / Math.max(20, moc);
  const giay = new Uint8Array(n);
  const hang = new Int32Array(n);
  let [dau, cuoi] = [0, 0];
  for (const i of hat) if (sang[i] < moc * 1.6 && lechMau(i) < choPhep * 0.6) (giay[i] = 1), (hang[cuoi++] = i);
  while (dau < cuoi) {
    const i = hang[dau++];
    const a = i % A;
    const b = (i / A) | 0;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [X, Y] = [a + x, b + y];
      if (X < 0 || Y < 0 || X >= A || Y >= B) continue;
      const j = Y * A + X;
      if (giay[j] || trong[j]) continue;
      // Màu giấy cũng ngả dần về phía gáy: cho ngả từ từ, còn đổi màu đột ngột là vật khác.
      const [m1, m2] = [am(i), am(j)];
      const buoc = Math.hypot(m1[0] - m2[0], m1[1] - m2[1]);
      if (lechMau(j) > choPhep && (buoc > choPhep * 0.3 || lechMau(j) > choPhep * 2.5)) continue;
      if (Math.abs(nenO[j] - nenO[i]) > 0.13 * Math.max(nenO[i], nenO[j]) + 2) continue;
      giay[j] = 1;
      hang[cuoi++] = j;
    }
  }
  return { A, B, mau, sang, toi, giay, trong, do0, lam0, moc, am, lechMau, choPhep };
}

function lonNhat(v, A, B, r) {
  const ra = new Float32Array(v.length);
  for (let b = 0; b < B; b++)
    for (let a = 0; a < A; a++) {
      let m = 0;
      for (let y = Math.max(0, b - r); y <= Math.min(B - 1, b + r); y++) for (let x = Math.max(0, a - r); x <= Math.min(A - 1, a + r); x++) m = Math.max(m, v[y * A + x]);
      ra[b * A + a] = m;
    }
  return ra;
}

/**
 * Gom các ô không phải giấy thành vùng, rồi chia hai loại:
 * dính mép trang mà không vuông vức là vật lạ (xoá), còn lại là tranh ảnh in trên trang (giữ).
 */
export function phanVung(g, diemChu = []) {
  const { A, B, giay, trong, am, do0, lam0, sang, toi, moc, lechMau, choPhep } = g;
  const soChu = new Uint16Array(A * B); // số chữ đã nhận ra trong từng ô
  for (const p of diemChu) {
    const [a, b] = [Math.floor(p.x * A), Math.floor(p.y * B)];
    if (a >= 0 && b >= 0 && a < A && b < B) soChu[b * A + a]++;
  }
  const la = new Uint8Array(A * B);
  for (let i = 0; i < la.length; i++) la[i] = giay[i] ? 0 : 1;
  const nhan = new Int32Array(A * B);
  const vatLa = new Uint8Array(A * B);
  const anh = new Uint8Array(A * B);
  const tranh = [];
  let so = 0;
  let dtXoa = 0;
  for (let s = 0; s < la.length; s++) {
    if (!la[s] || nhan[s]) continue;
    const o = [s];
    nhan[s] = ++so;
    let [x0, x1, y0, y1] = [A, 0, B, 0];
    for (let q = 0; q < o.length; q++) {
      const a = o[q] % A;
      const b = (o[q] / A) | 0;
      x0 = Math.min(x0, a);
      x1 = Math.max(x1, a);
      y0 = Math.min(y0, b);
      y1 = Math.max(y1, b);
      for (let y = Math.max(0, b - 1); y <= Math.min(B - 1, b + 1); y++)
        for (let x = Math.max(0, a - 1); x <= Math.min(A - 1, a + 1); x++) {
          const j = y * A + x;
          if (la[j] && !nhan[j]) (nhan[j] = so), o.push(j);
        }
    }
    // Vùng có chữ (nhiều ô vừa có nền sáng vừa có nét tối) thì không bao giờ xoá.
    let chu = 0;
    for (const j of o) if (!trong[j] && sang[j] > 0.35 * moc && toi[j] < 0.62 * sang[j]) chu++;
    // Chữ nằm hẳn bên trong vùng, không tính chữ sát viền ngón tay
    let dong = 0;
    for (const j of o) if (soChu[j] && [1, -1, A, -A].every((k) => la[j + k])) dong += soChu[j];
    const cungMau = o.filter((j) => !trong[j] && lechMau(j) < choPhep).length;
    const biBong = dong >= 4 && cungMau > 0.4 * o.length;
    const coChu = biBong || (chu > 0.12 * o.length && chu > 10);
    const [bw, bh] = [x1 - x0 + 1, y1 - y0 + 1];
    const kin = o.length / (bw * bh);
    const dt = o.length / (A * B);
    const cham = [x0 <= 1, y0 <= 1, x1 >= A - 2, y1 >= B - 2];
    if (cham.some(Boolean) && biBong) {
      // Giấy bị bóng che: vẫn là giấy, để bước sau làm trắng. Ô khác màu trong vùng là mặt bàn liền kề.
      for (const j of o)
        if (soChu[j] || (!trong[j] && lechMau(j) < choPhep)) giay[j] = 1;
        else vatLa[j] = 1;
      continue;
    }
    if (cham.some(Boolean)) {
      let da = 0;
      let ngoai = 0;
      for (const j of o) {
        const [r, l] = am(j);
        if (r - do0 > 0.03 && l - lam0 < -0.015) da++; // ám đỏ, bớt xanh: da tay
        ngoai += trong[j];
      }
      da /= o.length;
      const manh = (cham[0] || cham[2] ? bw < 0.07 * A : false) || (cham[1] || cham[3] ? bh < 0.06 * B : false);
      const vuong = kin > 0.88; // vuông vức: dễ là ảnh in tràn lề, chỉ xoá khi đúng màu da
      const boXoa = (manh && !coChu) || ngoai > 0.3 * o.length || (!coChu && (vuong ? da > 0.6 && dt < 0.12 : dt < 0.28));
      if (boXoa) {
        for (const j of o) vatLa[j] = 1;
        if (!manh && ngoai < 0.3 * o.length && dt > 0.002) dtXoa += dt;
        continue;
      }
    }
    if (o.length < 12 || bw < 4 || bh < 4) continue;
    for (const j of o) anh[j] = 1;
    if (kin > 0.55) for (let y = y0; y <= y1; y++) anh.fill(1, y * A + x0, y * A + x1 + 1); // chỗ trắng bên trong tranh
    if (dt > 0.004) tranh.push({ x0: x0 / A, y0: y0 / B, x1: (x1 + 1) / A, y1: (y1 + 1) / B, kin });
  }
  return { vatLa: noi(vatLa, A, B, 1), anh, tranh, dtXoa };
}
function noi(v, A, B, r) {
  const ra = new Uint8Array(v.length);
  for (let i = 0; i < v.length; i++) {
    if (!v[i]) continue;
    const [a, b] = [i % A, (i / A) | 0];
    for (let y = Math.max(0, b - r); y <= Math.min(B - 1, b + r); y++) for (let x = Math.max(0, a - r); x <= Math.min(A - 1, a + r); x++) ra[y * A + x] = 1;
  }
  return ra;
}

/** Lấp các ô không phải giấy bằng màu giấy xung quanh, rồi làm mượt. */
function trai(v, coGiay, A, B) {
  let t = new Float32Array(v.length);
  let g = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) if (coGiay[i]) (t[i] = v[i]), (g[i] = 1);
  const kq = Float32Array.from(t);
  const co = Float32Array.from(g);
  for (let r = 1; r < Math.max(A, B); r *= 2) {
    t = mo(t, A, B, r);
    g = mo(g, A, B, r);
    let thieu = 0;
    for (let i = 0; i < v.length; i++)
      if (!co[i]) {
        if (g[i] > 0.02) (kq[i] = t[i] / g[i]), (co[i] = 1);
        else thieu++;
      }
    if (!thieu) break;
  }
  return mo(mo(kq, A, B, 1), A, B, 1);
}

/**
 * Làm sạch cả trang, sửa thẳng trên d (RGBA).
 * @param {{xoaVat?: boolean}} [tuyChon] xoaVat: xoá ngón tay, góc áo, mặt bàn dính ở mép
 * @returns {{tranh: {x0,y0,x1,y1}[], daXoa: number}} vùng tranh ảnh (toạ độ 0..1) và phần trang đã xoá
 */
export function lamSach(d, W, H, { xoaVat = true, chu = null } = {}) {
  const bien = chu ? timBien(d, W, H, chu) : [];
  // Phần ngoài mép trang vừa tìm (chồng giấy, trang bên) coi như nằm ngoài ảnh.
  for (const e of bien)
    for (let y = 0; y < H; y++) {
      const x = Math.max(0, Math.min(W, Math.round(e.a + ((e.b - e.a) * y) / H)));
      const [x0, x1] = e.phai ? [x, W] : [0, x];
      for (let o = (y * W + x0) * 4, k = (y * W + x1) * 4; o < k; o += 4) (d[o] = d[o + 1] = d[o + 2] = 255), (d[o + 3] = 0);
    }
  const g = xetGiay(d, W, H);
  const { A, B } = g;
  const v = phanVung(g, chu?.diem);
  const nen = g.mau.map((m) => trai(m, g.giay, A, B));
  const n = W * H;

  // Chuẩn hoá theo màu giấy tại chỗ: giấy thành 1, đồng thời hết ám màu đèn.
  const Y = new Float32Array(n);
  const C1 = new Float32Array(n); // đỏ - sáng
  const C2 = new Float32Array(n); // lam - sáng
  const [N0, N1, N2] = nen;
  const h0 = new Float32Array(W);
  const h1 = new Float32Array(W);
  const h2 = new Float32Array(W);
  for (let y = 0, i = 0, o = 0; y < H; y++) {
    const fy = Math.max(0, Math.min(B - 1.001, (y + 0.5) / O - 0.5));
    const b = fy | 0;
    const dy = fy - b;
    for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(A - 1.001, (x + 0.5) / O - 0.5));
      const a = fx | 0;
      const dx = fx - a;
      const j = b * A + a;
      const k1 = (1 - dx) * (1 - dy), k2 = dx * (1 - dy), k3 = (1 - dx) * dy, k4 = dx * dy;
      h0[x] = N0[j] * k1 + N0[j + 1] * k2 + N0[j + A] * k3 + N0[j + A + 1] * k4 + 0.01;
      h1[x] = N1[j] * k1 + N1[j + 1] * k2 + N1[j + A] * k3 + N1[j + A + 1] * k4 + 0.01;
      h2[x] = N2[j] * k1 + N2[j + 1] * k2 + N2[j + A] * k3 + N2[j + A + 1] * k4 + 0.01;
    }
    for (let x = 0; x < W; x++, i++, o += 4) {
      const r = d[o] / h0[x];
      const c = d[o + 2] / h2[x];
      const s = r * 0.3 + (d[o + 1] / h1[x]) * 0.59 + c * 0.11;
      Y[i] = s;
      C1[i] = r - s;
      C2[i] = c - s;
    }
  }

  // Độ nhiễu: chênh lệch với trung bình hai điểm bên cạnh, đo trên giấy trắng
  const nh = [];
  const nhM = [];
  for (let b = 1; b < B - 1; b += 2)
    for (let a = 1; a < A - 1; a += 2) {
      const j = b * A + a;
      if (!g.giay[j] || g.sang[j] - g.toi[j] > 0.25 * g.sang[j] + 6) continue;
      const i = (b * O + 3) * W + a * O + 3;
      nh.push(Math.abs(Y[i] - (Y[i - 2] + Y[i + 2]) / 2));
      nhM.push(Math.abs(C1[i] - (C1[i - 2] + C1[i + 2]) / 2));
    }
  const tv = (ds) => ds.sort((x, y) => x - y)[ds.length >> 1] || 0;
  const nhieu = tv(nh) * 1.21;
  const nhieuM = tv(nhM) * 1.21;

  let Z = Y;
  if (nhieu > 0.012) Z = locGiuMep(Y, W, H, nhieu > 0.05 ? 3 : 2, (1.6 * nhieu) ** 2);
  if (nhieuM > 0.02) for (const c of [C1, C2]) c.set(mo(c, W, H, nhieuM > 0.06 ? 4 : 2));

  // Mực đậm tới đâu: thiếu sáng, nhoè thì mực chỉ xám nhạt, cần kéo xuống đen
  const muc = [];
  const E = 6;
  for (let b = 0; b + E <= B; b += E)
    for (let a = 0; a + E <= A; a += E) {
      let ok = 1;
      let it = 9;
      for (let y = 0; y < E; y++) for (let x = 0; x < E; x++) ok &= g.giay[(b + y) * A + a + x];
      if (!ok) continue;
      for (let y = b * O; y < Math.min(H, (b + E) * O); y += 2) for (let x = a * O, i = y * W + x; x < Math.min(W, (a + E) * O); x += 2, i += 2) if (Z[i] < it) it = Z[i];
      if (it < 0.86) muc.push(it);
    }
  muc.sort((x, y) => x - y);
  const den = muc.length > 8 ? Math.max(0.05, Math.min(0.62, muc[Math.floor(muc.length * 0.45)])) : 0.15;
  const trang = Math.max(0.8, Math.min(0.93, 0.95 - 1.2 * Math.min(nhieu, 0.05)));

  // Làm nét: cộng thêm phần khác biệt với bản mờ, bỏ qua dao động cỡ nhiễu
  const net = mo(mo(Z, W, H, 1), W, H, 1);
  const bo = 0.012 + 1.2 * (Z === Y ? nhieu : nhieu * 0.35);
  const manh = nhieu > 0.012 ? 0.6 : 0.9;
  const mocMau = 0.07 + 2 * nhieuM * (nhieuM > 0.02 ? 0.4 : 1);
  const goc = den * 0.82;
  const gian = 1 / (trang - goc);
  const bo2 = mocMau * mocMau;
  const loai = xoaVat ? v.vatLa : g.trong;
  for (let y = 0, i = 0, o = 0; y < H; y++) {
    const jb = Math.min(B - 1, (y / O) | 0) * A;
    for (let x = 0; x < W; x++, i++, o += 4) {
      const j = jb + ((x / O) | 0);
      d[o + 3] = 255;
      if (loai[j]) {
        d[o] = d[o + 1] = d[o + 2] = 255;
        continue;
      }
      let s = Z[i];
      let r = C1[i];
      let l = C2[i];
      if (!v.anh[j]) {
        // tranh ảnh thì giữ tông tự nhiên; phần còn lại làm nét và kéo tương phản
        const e = s - net[i];
        if (e > bo) s += manh * (e - bo);
        else if (e < -bo) s += manh * (e + bo);
        s = (s - goc) * gian;
        // màu nhạt chỉ là ám đèn: bỏ; con dấu, chữ ký màu rõ: giữ
        const c2 = r * r + l * l;
        if (c2 <= bo2) r = l = 0;
        else {
          const k = Math.min(1, (Math.sqrt(c2) - mocMau) / 0.06) * (s > 0.97 ? 0.4 : 1);
          r *= k;
          l *= k;
        }
      }
      s = s < 0 ? 0 : s > 1 ? 255 : s * 255;
      d[o] = s + 255 * r;
      d[o + 1] = s - (r * 0.3 + l * 0.11) * 432.2;
      d[o + 2] = s + 255 * l;
    }
  }
  if (xoaVat) {
    donVien(d, W, H);
    if (chu) donLe(d, W, H, chu);
  }
  return { bien, tranh: v.tranh, daXoa: xoaVat ? v.dtXoa : 0, coVat: v.dtXoa > 0, nhieu, den };
}

/** Vệt tối mảnh còn sót ngay sát mép ảnh: đi từ mép vào, gặp giấy trắng thì dừng. */
function donVien(d, W, H) {
  const chay = (soHang, sau, dau, buoc) => {
    for (let h = 0; h < soHang; h++) {
      let trangLien = 0;
      let k = 0;
      for (; k < sau && trangLien < 4; k++) trangLien = d[dau(h) + k * buoc + 1] > 235 ? trangLien + 1 : 0;
      if (trangLien < 4) continue; // tối suốt cả dải: không phải vệt mép
      for (let i = 0; i < k; i++) d.fill(255, dau(h) + i * buoc, dau(h) + i * buoc + 4);
    }
  };
  const [sx, sy] = [Math.round(W * 0.018), Math.round(H * 0.013)];
  chay(H, sx, (y) => y * W * 4, 4);
  chay(H, sx, (y) => (y * W + W - 1) * 4, -4);
  chay(W, sy, (x) => x * 4, W * 4);
  chay(W, sy, (x) => ((H - 1) * W + x) * 4, -W * 4);
}

/** Nét kẻ dài mảnh nằm ngoài lề chữ là mép giấy còn sót, không phải nội dung. */
function donLe(d, W, H, chu) {
  const k = 4;
  const [w, h] = [Math.floor(W / k), Math.floor(H / k)];
  const muc = new Uint8Array(w * h);
  const [tr, ph] = [(chu.trai - 1.5 * chu.cao) * w, (chu.phai + 1.5 * chu.cao) * w];
  const [tren, duoi] = [0.03 * h, 0.97 * h];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > tr && x < ph && y > tren && y < duoi) continue;
      let v = 255;
      for (let b = 0; b < k; b++) for (let a = 0, o = ((y * k + b) * W + x * k) * 4 + 1; a < k; a++, o += 4) if (d[o] < v) v = d[o];
      if (v < 238) muc[y * w + x] = 1;
    }
  const cao = Math.max(3, chu.cao * w);
  const toi = (x, y) => d[(Math.min(H - 1, y * k + 2) * W + Math.min(W - 1, x * k + 2)) * 4 + 1] < 238;
  for (const m of mangLien(muc, w, h)) {
    // Nối liền vào phần trong (đường ngang của bảng) thì là nội dung.
    let noiVao = 0;
    for (const x of [m.x0 - 1, m.x1 + 1]) if (x > tr && x < ph) for (let y = m.y0; y <= m.y1; y++) noiVao += toi(x, y) && toi(x + (x < m.x0 ? 1 : -1), y);
    if (noiVao) continue;
    const [bw, bh] = [m.x1 - m.x0 + 1, m.y1 - m.y0 + 1];
    const le = m.x1 <= tr + 1 || m.x0 >= ph - 1;
    const mepTren = m.y1 <= tren + 1 || m.y0 >= duoi - 1;
    const bien = m.x0 < 2 || m.y0 < 2 || m.x1 > w - 3 || m.y1 > h - 3;
    if (!((le && bh > 4 * bw && bh > 4 * cao) || (mepTren && bw > 4 * bh && bw > 4 * cao) || (bien && (le || mepTren)))) continue;
    for (let y = Math.max(0, (m.y0 - 1) * k); y < Math.min(H, (m.y1 + 2) * k); y++) d.fill(255, (y * W + Math.max(0, (m.x0 - 1) * k)) * 4, (y * W + Math.min(W, (m.x1 + 2) * k)) * 4);
  }
}

/**
 * Hai bên phần chữ, tìm mép trang: đường sáng tối dài suốt chiều dọc nằm gần chữ nhất.
 * Chỉ nhận khi bên ngoài đường đó còn thứ khác (chồng giấy, trang bên cạnh), để không cắt nhầm khung trang trí.
 * @param {{trai: number, phai: number, cao: number}} chu phần chữ và cỡ chữ, tính theo bề ngang trang
 */
function timBien(d, W, H, chu) {
  const w = Math.min(500, W);
  const k = W / w;
  const h = Math.round(H / k);
  const x = new Float32Array(w * h);
  for (let b = 0, i = 0; b < h; b++)
    for (let a = 0; a < w; a++, i++) {
      let s = 0;
      let n = 0;
      for (let v = (b * k) | 0; v < Math.min(H, (b + 1) * k); v++) for (let u = (a * k) | 0, o = (v * W + u) * 4; u < Math.min(W, (a + 1) * k); u++, o += 4) (s += d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11), n++;
      x[i] = s / n;
    }
  const m = mo(x, w, h, 1);
  // Đường kẻ ngang của bảng: đường dọc nào có nhiều đường ngang dừng tại đó là viền bảng, không phải mép giấy.
  const { ngang } = timKe(tachMuc(khuBong(new Uint8Array(x), w, h), w, h, 8, 14), w, h, { daiNgang: w / 14 });
  const vienBang = (X, phai) => ngang.filter((k) => Math.abs((phai ? k.x1 : k.x0) - X) < 7).length >= 3;
  const N = 70;
  const lech = (a, b) => Math.abs(a - b) / Math.max(20, a, b);
  const ra = [];
  for (const phai of [true, false]) {
    const p = phai ? 1 : -1;
    const dau = Math.round((phai ? chu.phai : chu.trai) * w + p * 1.6 * chu.cao * w);
    let tot = null;
    for (let i = dau; i > 3 && i < w - 4 && !tot; i += p) {
      let ung = null;
      for (let t = -14; t <= 14; t++) {
        const [a, b] = [i, i + p * Math.abs(t)];
        const [tr, du] = t < 0 ? [b, a] : [a, b];
        if (Math.max(tr, du) > w - 4 || Math.min(tr, du) < 4) continue;
        let co = 0;
        for (let j = 0; j < N; j++) {
          const y = Math.round(h * (0.05 + (0.9 * j) / (N - 1)));
          const X = Math.round(tr + ((du - tr) * y) / h);
          const o = y * w + X;
          if (Math.max(lech(m[o - 2], m[o + 2]), lech(m[o - 1], m[o + 2]), lech(m[o - 2], m[o + 1])) > 0.055) co++;
        }
        if (co > 0.62 * N && (!ung || co > ung.co)) ung = { co, tr, du };
      }
      if (ung && !vienBang((ung.tr + ung.du) / 2, phai)) tot = ung;
    }
    if (!tot) continue;
    // Còn dòng chữ nằm ngoài đường này thì nó là mép bóng đổ, không phải mép giấy.
    const vuot = chu.diem.filter((q) => p * (q.x * w - (tot.tr + (tot.du - tot.tr) * q.y)) > 0).length;
    if (vuot >= 2) continue;
    // bên ngoài có gì không
    let vet = 0;
    let n = 0;
    for (let y = 2; y < h - 2; y += 3) {
      const X = Math.round(tot.tr + ((tot.du - tot.tr) * y) / h) + p * 4;
      for (let u = X; u > 1 && u < w - 2; u += p) (n++, (vet += lech(m[y * w + u - 1], m[y * w + u + 1]) > 0.04));
    }
    if (n && vet < 0.05 * n && n / (h / 3) > 0.03 * w) continue;
    // cắt sát phía trong mép
    const lui = -p * 1;
    ra.push({ phai, a: (tot.tr + lui) * k, b: (tot.du + lui) * k });
  }
  return ra;
}

/** Lọc nhiễu mà giữ nét chữ (guided filter tự dẫn). */
function locGiuMep(x, W, H, r, eps) {
  const tb = mo(x, W, H, r);
  const b2 = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) b2[i] = x[i] * x[i];
  const v = mo(b2, W, H, r);
  const a = b2;
  for (let i = 0; i < x.length; i++) {
    const s = Math.max(0, v[i] - tb[i] * tb[i]);
    a[i] = s / (s + eps);
    tb[i] *= 1 - a[i];
  }
  const ma = mo(a, W, H, r);
  const mb = mo(tb, W, H, r);
  for (let i = 0; i < x.length; i++) ma[i] = ma[i] * x[i] + mb[i];
  return ma;
}
