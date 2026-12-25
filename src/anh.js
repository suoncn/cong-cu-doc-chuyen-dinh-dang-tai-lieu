// Các phép xử lý ảnh dùng chung. Hàm làm việc trên mảng số để thử được ngoài trình duyệt.
import { LoiCongCu } from './tai-nguyen.js';

export function taoCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
}
export const net = (c) => c.getContext('2d', { willReadFrequently: true });

/** Mở ảnh (đúng chiều theo EXIF) thành canvas, thu nhỏ nếu cạnh dài quá toiDa. */
export async function moAnh(a, toiDa = 5000) {
  let nguon = a;
  if (a instanceof Blob) {
    try {
      nguon = await createImageBitmap(a, { imageOrientation: 'from-image' });
    } catch {
      nguon = await moBangThe(a);
    }
  }
  const [w, h] = [nguon.naturalWidth || nguon.width, nguon.naturalHeight || nguon.height];
  const k = Math.min(1, toiDa / Math.max(w, h));
  if (k === 1 && nguon instanceof HTMLCanvasElement) return nguon;
  const c = taoCanvas(w * k, h * k);
  const g = net(c);
  g.fillStyle = '#fff'; // ảnh PNG trong suốt thì lót nền trắng
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(nguon, 0, 0, c.width, c.height);
  nguon.close?.();
  return c;
}
function moBangThe(blob) {
  return new Promise((xong, hong) => {
    const i = new Image();
    const u = URL.createObjectURL(blob);
    i.onload = () => (URL.revokeObjectURL(u), xong(i));
    i.onerror = () => (URL.revokeObjectURL(u), hong(new LoiCongCu('sai-loai', `Không mở được ảnh “${blob.name || ''}”. Dùng ảnh JPG hoặc PNG.`)));
    i.src = u;
  });
}
/**
 * Canvas -> tệp JPEG. Không dùng canvas.toBlob: Chrome chỉ nén khi trang rảnh,
 * nên lúc camera đang mở có thể phải chờ tới 7 giây. toDataURL nén ngay, chừng 30-50 ms.
 */
export async function sangJpeg(c, chatLuong = 0.9) {
  const u = c.toDataURL('image/jpeg', chatLuong);
  if (!u.startsWith('data:image/jpeg')) throw new LoiCongCu('bo-nho', 'Máy không đủ bộ nhớ để xử lý ảnh này.');
  const s = atob(u.slice(u.indexOf(',') + 1));
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Blob([b], { type: 'image/jpeg' });
}

/** RGBA -> xám. */
export function sangXam(rgba) {
  const n = rgba.length >> 2;
  const x = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) x[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return x;
}

/** Ước lượng độ sáng nền giấy: thu nhỏ lấy điểm sáng, rồi làm mượt. Trả về bản đồ nhỏ. */
export function nenGiay(x, w, h, o = 16) {
  const W = Math.ceil(w / o);
  const H = Math.ceil(h / o);
  let m = new Uint8Array(W * H);
  const dem = new Uint16Array(256);
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      dem.fill(0);
      let n = 0;
      for (let y = Y * o; y < Math.min(h, (Y + 1) * o); y += 2) for (let xx = X * o; xx < Math.min(w, (X + 1) * o); xx += 2) dem[x[y * w + xx]]++, n++;
      let v = 255; // mức sáng mà 85% điểm trong ô tối hơn
      for (let bo = n * 0.15, t = 0; v > 0; v--) if ((t += dem[v]) > bo) break;
      m[Y * W + X] = v;
    }
  m = loc(m, W, H, 2, Math.max); // lấp chỗ chữ dày hoặc bảng tô đậm
  m = loc(m, W, H, 2, Math.min);
  return { m: mo(mo(m, W, H, 2), W, H, 2), W, H, o };
}
function loc(m, W, H, r, ham) {
  const chay = (vao, ngang) => {
    const ra = new Uint8Array(vao.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let v = vao[y * W + x];
        for (let d = -r; d <= r; d++) {
          const X = ngang ? x + d : x;
          const Y = ngang ? y : y + d;
          if (X >= 0 && X < W && Y >= 0 && Y < H) v = ham(v, vao[Y * W + X]);
        }
        ra[y * W + x] = v;
      }
    return ra;
  };
  return chay(chay(m, true), false);
}
export function mo(m, W, H, r) {
  const chay = (vao, ngang) => {
    const ra = new Float32Array(vao.length);
    const [A, B] = ngang ? [H, W] : [W, H];
    const [ba, bb] = ngang ? [W, 1] : [1, W];
    for (let a = 0; a < A; a++) {
      let t = 0;
      const lay = (b) => vao[a * ba + Math.max(0, Math.min(B - 1, b)) * bb];
      for (let b = -r; b <= r; b++) t += lay(b);
      for (let b = 0; b < B; b++) {
        ra[a * ba + b * bb] = t / (2 * r + 1);
        t += lay(b + r + 1) - lay(b - r);
      }
    }
    return ra;
  };
  return chay(chay(m, true), false);
}
function layNen(nen, w, h, cham) {
  // nội suy bản đồ nền, gọi cham(chỉ số điểm, độ sáng nền)
  const { m, W, H, o } = nen;
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(H - 1.001, (y + 0.5) / o - 0.5));
    const Y = fy | 0;
    const dy = H > 1 ? fy - Y : 0;
    const Y2 = Math.min(H - 1, Y + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(W - 1.001, (x + 0.5) / o - 0.5));
      const X = fx | 0;
      const dx = W > 1 ? fx - X : 0;
      const X2 = Math.min(W - 1, X + 1);
      const t = m[Y * W + X] * (1 - dx) + m[Y * W + X2] * dx;
      const d = m[Y2 * W + X] * (1 - dx) + m[Y2 * W + X2] * dx;
      cham(y * w + x, t * (1 - dy) + d * dy);
    }
  }
}

/** Khử bóng: chia cho độ sáng nền để giấy trắng đều. */
export function khuBong(x, w, h) {
  const ra = new Uint8Array(x.length);
  layNen(nenGiay(x, w, h), w, h, (i, n) => (ra[i] = Math.min(255, (x[i] * 255) / Math.max(40, n))));
  return ra;
}

/** Làm giấy trắng, chữ rõ mà vẫn giữ màu con dấu, chữ ký. Sửa thẳng trên canvas. */
export function lamRo(c) {
  const g = net(c);
  const d = g.getImageData(0, 0, c.width, c.height);
  const a = d.data;
  const n = a.length >> 2;
  const kenh = new Uint8Array(n);
  const cong = new Uint8Array(1024);
  // đường cong: kéo nền giấy gần trắng thành trắng hẳn, chữ đậm thêm
  for (let i = 0; i < 1024; i++) {
    const v = i / 1023;
    cong[i] = 255 * Math.max(0, Math.min(1, (v - 0.12) / 0.78));
  }
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < n; i++) kenh[i] = a[i * 4 + k];
    layNen(nenGiay(kenh, c.width, c.height), c.width, c.height, (i, nen) => {
      a[i * 4 + k] = cong[Math.min(1023, (kenh[i] * 1023) / Math.max(40, nen)) | 0];
    });
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Điểm tối hơn hẳn vùng xung quanh. Trả về 1 là mực. */
export function tachMuc(x, w, h, r = 15, cach = 18) {
  const tb = mo(x, w, h, r);
  const ra = new Uint8Array(x.length);
  for (let i = 0; i < x.length; i++) ra[i] = x[i] < tb[i] - cach && x[i] < 200 ? 1 : 0;
  return ra;
}

/**
 * Tìm đường kẻ ngang và dọc trong ảnh mực.
 * @returns {{ngang: {x0,x1,y,day}[], doc: {y0,y1,x,day}[], mat: Uint8Array}} mat đánh dấu điểm thuộc đường kẻ
 */
export function timKe(muc, w, h, { daiNgang = w / 25, daiDoc = h / 40, dayToiDa = Math.max(6, w / 180) } = {}) {
  const mat = new Uint8Array(muc.length);
  const mot = (A, B, ba, bb, dai) => {
    // quét từng hàng (hoặc cột), giữ các đoạn mực liền đủ dài, cho đứt 2 điểm
    const doan = [];
    for (let a = 0; a < A; a++) {
      let dau = -1;
      let cuoi = -1;
      for (let b = 0; b <= B; b++) {
        const co = b < B && muc[a * ba + b * bb];
        if (co) {
          if (dau < 0) dau = b;
          cuoi = b;
        } else if (dau >= 0 && (b - cuoi > 2 || b === B)) {
          if (cuoi - dau + 1 >= dai) doan.push({ a, b0: dau, b1: cuoi });
          dau = -1;
        }
      }
    }
    // gộp các đoạn chạm nhau ở hàng kề (đường kẻ dày hoặc hơi nghiêng)
    const nhom = [];
    let mo = [];
    for (const d of doan) {
      mo = mo.filter((n) => d.a - n.cuoiA <= 2);
      const cham = mo.filter((n) => n.duoi.some((e) => d.a - e.a <= 2 && d.b0 <= e.b1 + 3 && d.b1 >= e.b0 - 3));
      let n = cham[0];
      if (!n) nhom.push((n = { cac: [], duoi: [] })), mo.push(n);
      for (const kia of cham.slice(1)) {
        n.cac.push(...kia.cac);
        n.duoi.push(...kia.duoi);
        nhom.splice(nhom.indexOf(kia), 1);
        mo.splice(mo.indexOf(kia), 1);
      }
      n.cac.push(d);
      n.duoi = n.duoi.filter((e) => d.a - e.a <= 2);
      n.duoi.push(d);
      n.cuoiA = d.a;
    }
    const ke = [];
    for (const n of nhom) {
      let [b0, b1, s, sa] = [Infinity, -1, 0, 0];
      for (const d of n.cac) {
        const l = d.b1 - d.b0 + 1;
        b0 = Math.min(b0, d.b0);
        b1 = Math.max(b1, d.b1);
        s += l;
        sa += l * d.a;
      }
      const day = s / (b1 - b0 + 1);
      if (day > dayToiDa) continue; // mảng đặc, không phải đường kẻ
      for (const d of n.cac) for (let b = d.b0; b <= d.b1; b++) mat[d.a * ba + b * bb] = 1;
      ke.push({ b0, b1, a: sa / s, day });
    }
    return ke;
  };
  const ngang = mot(h, w, w, 1, daiNgang).map((k) => ({ x0: k.b0, x1: k.b1 + 1, y: k.a + 0.5, day: k.day }));
  const doc = mot(w, h, 1, w, daiDoc).map((k) => ({ y0: k.b0, y1: k.b1 + 1, x: k.a + 0.5, day: k.day }));
  return { ngang, doc, mat };
}

/** Tô trắng những điểm thuộc đường kẻ, nới ra r điểm. */
export function xoaKe(x, mat, w, h, r = 2) {
  for (let y = 0; y < h; y++)
    for (let xx = 0; xx < w; xx++)
      if (mat[y * w + xx])
        for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) x.fill(255, Y * w + Math.max(0, xx - r), Y * w + Math.min(w, xx + r + 1));
  return x;
}
