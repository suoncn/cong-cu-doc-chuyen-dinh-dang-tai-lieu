// Tải các tệp nặng một lần rồi cất trong bộ nhớ đệm của trình duyệt.
let goc = '/cong-cu/';
let danhSach;
const KHO = 'cong-cu-tai-lieu';

/** Đổi thư mục chứa tài nguyên (mặc định /cong-cu/). */
export function datGoc(duong) {
  goc = duong.endsWith('/') ? duong : duong + '/';
  danhSach = undefined;
}
export const duongGoc = () => new URL(goc, location.href).href;

export class LoiCongCu extends Error {
  /** @param {string} ma mã lỗi ngắn, @param {string} loi lời giải thích cho người dùng */
  constructor(ma, loi, nguyenNhan) {
    super(loi, { cause: nguyenNhan });
    this.name = 'LoiCongCu';
    this.ma = ma;
  }
}

async function layDanhSach() {
  danhSach ??= (async () => {
    const r = await fetch(duongGoc() + 'danh-sach.json', { cache: 'no-cache' });
    if (!r.ok) throw new LoiCongCu('mang', 'Không tải được công cụ. Kiểm tra mạng rồi thử lại.');
    const ds = await r.json();
    donKhoCu(ds);
    return ds;
  })().catch((e) => {
    danhSach = undefined;
    throw e instanceof LoiCongCu ? e : new LoiCongCu('mang', 'Không tải được công cụ. Kiểm tra mạng rồi thử lại.', e);
  });
  return danhSach;
}

async function moKho() {
  try {
    return await caches.open(KHO);
  } catch {
    return null; // chế độ ẩn danh hoặc trình duyệt chặn
  }
}

async function donKhoCu(ds) {
  const kho = await moKho();
  if (!kho) return;
  const con = new Set(Object.values(ds.tep).flatMap((t) => (t.khuc || []).map((k) => duongGoc() + k)));
  for (const yc of await kho.keys()) if (!con.has(yc.url)) kho.delete(yc);
}

async function taiKhuc(url, kho, daCo) {
  const cu = kho && (await kho.match(url));
  if (cu) {
    const b = await cu.blob();
    daCo(b.size);
    return b;
  }
  let r;
  try {
    r = await fetch(url);
  } catch (e) {
    throw new LoiCongCu('mang', 'Mất mạng khi đang tải công cụ. Thử lại khi mạng ổn hơn.', e);
  }
  if (!r.ok) throw new LoiCongCu('mang', 'Không tải được công cụ. Kiểm tra mạng rồi thử lại.');
  const doc = r.body.getReader();
  const manh = [];
  for (;;) {
    let x;
    try {
      x = await doc.read();
    } catch (e) {
      throw new LoiCongCu('mang', 'Mất mạng khi đang tải công cụ. Thử lại khi mạng ổn hơn.', e);
    }
    if (x.done) break;
    manh.push(x.value);
    daCo(x.value.length);
  }
  const b = new Blob(manh);
  try {
    await kho?.put(url, new Response(b));
  } catch {
    /* hết chỗ lưu thì lần sau tải lại */
  }
  return b;
}

/** Đường dẫn của tệp để nguyên. */
export async function duongTep(ten) {
  const ds = await layDanhSach();
  return duongGoc() + ds.tep[ten].duong;
}

/**
 * Tải các tệp nén, ghép khúc và giải nén.
 * @param {string[]} ten
 * @param {(phan: number, tongByte: number) => void} [tienDo] phan từ 0 đến 1
 * @returns {Promise<Blob[]>}
 */
export async function taiTep(ten, tienDo) {
  const ds = await layDanhSach();
  const kho = await moKho();
  const tong = ten.reduce((s, t) => s + ds.tep[t].byte, 0);
  let da = 0;
  const cong = (n) => {
    da += n;
    tienDo?.(Math.min(1, da / tong), tong);
  };
  return Promise.all(
    ten.map(async (t) => {
      const khuc = await Promise.all(ds.tep[t].khuc.map((k) => taiKhuc(duongGoc() + k, kho, cong)));
      return new Response(new Blob(khuc).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    }),
  );
}

/** Đã tải sẵn trong máy chưa. */
export async function daTaiSan(ten) {
  try {
    const ds = await layDanhSach();
    const kho = await moKho();
    if (!kho) return false;
    for (const t of ten) for (const k of ds.tep[t].khuc) if (!(await kho.match(duongGoc() + k))) return false;
    return true;
  } catch {
    return false;
  }
}

/** Tổng dung lượng phải tải, tính bằng byte. */
export async function dungLuong(ten) {
  const ds = await layDanhSach();
  return ten.reduce((s, t) => s + ds.tep[t].byte, 0);
}
