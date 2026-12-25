// Từ vị trí từng chữ trên trang, dựng lại đoạn văn, bảng và phần chia hai cột
// (quốc hiệu, chữ ký). Dùng chung cho PDF có sẵn chữ và cho ảnh đã đọc chữ.
// Mọi số đo tính bằng điểm (pt), gốc ở góc trên bên trái.

/**
 * @typedef {{t:string,x0:number,x1:number,y:number,co:number,dam?:boolean,ng?:boolean,gach?:boolean,font?:string,mau?:string,ma?:any}} Chu
 *   y là đường chân chữ, co là cỡ chữ
 * @typedef {{rong:number,cao:number,chu:Chu[],ngang:{x0:number,x1:number,y:number}[],doc:{x:number,y0:number,y1:number}[],anh?:any[]}} Trang
 */

const giua = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : 0;
};
const DAU_MUC = /^([-–—•+*●▪◦]|\(?\d{1,2}(\.\d{1,2})*[.)]|\(?[a-zđA-ZĐ][.)]|[IVX]{1,5}[.)]|Điều\s+\d+)(\s|$)/u;

/** Lề chung cho cả tài liệu, để các trang thẳng hàng với nhau. */
export function timLe(cacTrang) {
  const rong = cacTrang[0].rong;
  const x0 = [];
  const x1 = [];
  for (const t of cacTrang) {
    if (Math.abs(t.rong - rong) > 2) continue;
    for (const d of gomDong(t.chu)) for (const s of d) x0.push(s.x0), x1.push(s.x1);
  }
  if (!x0.length) return { trai: 56, phai: rong - 56 };
  x0.sort((a, b) => a - b);
  x1.sort((a, b) => a - b);
  // bỏ qua vài dòng lẻ thò ra ngoài
  const trai = Math.max(14, x0[Math.floor(x0.length * 0.02)]);
  const cuoi = x1[Math.ceil(x1.length * 0.98) - 1];
  const phai = Math.min(rong - 14, Math.max(cuoi, rong - Math.max(trai, 57)));
  return { trai, phai };
}

/** Gom chữ thành dòng; mỗi dòng gồm các cụm cách xa nhau. */
export function gomDong(chu) {
  const xep = chu.filter((c) => c.t.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const dong = [];
  for (const c of xep) {
    let d;
    for (let i = dong.length - 1; i >= 0 && i >= dong.length - 6; i--) {
      if (Math.abs(dong[i].y - c.y) < 0.35 * Math.min(dong[i].co, c.co)) {
        d = dong[i];
        break;
      }
    }
    if (!d) dong.push((d = { y: c.y, co: c.co, chu: [] }));
    d.chu.push(c);
  }
  return dong
    .sort((a, b) => a.y - b.y)
    .map((d) => {
      d.chu.sort((a, b) => a.x0 - b.x0);
      const cum = [];
      for (const c of d.chu) {
        const s = cum[cum.length - 1];
        if (s && c.x0 - s.x1 < 1.7 * Math.max(s.co, c.co)) {
          s.chu.push(c);
          s.x1 = Math.max(s.x1, c.x1);
        } else cum.push({ chu: [c], x0: c.x0, x1: c.x1, y: d.y, co: c.co });
      }
      for (const s of cum) {
        // cỡ chữ của cụm là cỡ chiếm nhiều bề ngang nhất
        const m = new Map();
        for (const c of s.chu) m.set(c.co, (m.get(c.co) || 0) + c.x1 - c.x0);
        s.co = [...m].sort((a, b) => b[1] - a[1])[0][0];
        s.tren = s.y - 0.8 * s.co;
        s.duoi = s.y + 0.22 * s.co;
      }
      return cum;
    });
}

// ---------------------------------------------------------------- bảng có kẻ

function gopKe(ke, a, b0, b1) {
  const ra = [];
  for (const k of [...ke].sort((p, q) => p[a] - q[a] || p[b0] - q[b0])) {
    const m = ra.find((r) => Math.abs(r[a] - k[a]) < 2.2 && k[b0] <= r[b1] + 3 && k[b1] >= r[b0] - 3);
    if (m) (m[b0] = Math.min(m[b0], k[b0])), (m[b1] = Math.max(m[b1], k[b1]));
    else ra.push({ ...k });
  }
  return ra;
}
const cum = (so, cach) => {
  const s = [...so].sort((a, b) => a - b);
  const ra = [];
  for (const v of s) {
    const c = ra[ra.length - 1];
    if (c && v - c[c.length - 1] < cach) c.push(v);
    else ra.push([v]);
  }
  return ra.map((c) => c.reduce((a, b) => a + b) / c.length);
};

export function timBang(trang) {
  const ngang = gopKe(trang.ngang, 'y', 'x0', 'x1');
  const doc = gopKe(trang.doc, 'x', 'y0', 'y1');
  const nut = [...ngang, ...doc];
  const cha = nut.map((_, i) => i);
  const goc = (i) => (cha[i] === i ? i : (cha[i] = goc(cha[i])));
  ngang.forEach((h, i) =>
    doc.forEach((v, j) => {
      if (v.x > h.x0 - 4 && v.x < h.x1 + 4 && h.y > v.y0 - 4 && h.y < v.y1 + 4) cha[goc(i)] = goc(ngang.length + j);
    }),
  );
  const nhom = new Map();
  nut.forEach((k, i) => {
    const g = goc(i);
    if (!nhom.has(g)) nhom.set(g, { h: [], v: [] });
    nhom.get(g)[i < ngang.length ? 'h' : 'v'].push(k);
  });
  const bang = [];
  for (const { h, v } of nhom.values()) {
    if (h.length < 2 || !v.length) continue;
    const L = Math.min(...h.map((k) => k.x0), ...v.map((k) => k.x));
    const R = Math.max(...h.map((k) => k.x1), ...v.map((k) => k.x));
    let xs = cum([...v.map((k) => k.x)], 5);
    if (xs[0] - L > 8) xs.unshift(L); // bảng không kẻ cạnh trái, phải
    if (R - xs[xs.length - 1] > 8) xs.push(R);
    const ys = cum(h.map((k) => k.y), 4);
    if (xs.length < 2 || ys.length < 2) continue;
    if (xs.length === 2 && ys.length === 2 && (R - L) * (ys[1] - ys[0]) > 0.45 * trang.rong * trang.cao) continue; // khung viền trang
    const coDoc = (c, y) => v.some((k) => Math.abs(k.x - xs[c]) < 4 && k.y0 < y + 1 && k.y1 > y - 1);
    const coNgang = (r, x) => h.some((k) => Math.abs(k.y - ys[r]) < 4 && k.x0 < x + 1 && k.x1 > x - 1);
    const nR = ys.length - 1;
    const nC = xs.length - 1;
    const da = Array.from({ length: nR }, () => Array(nC).fill(null));
    const o = [];
    for (let r = 0; r < nR; r++)
      for (let c = 0; c < nC; c++) {
        if (da[r][c]) continue;
        const gx = (k) => (xs[k] + xs[k + 1]) / 2;
        const gy = (k) => (ys[k] + ys[k + 1]) / 2;
        let c2 = c;
        while (c2 + 1 < nC && !da[r][c2 + 1] && !coDoc(c2 + 1, gy(r))) c2++;
        let r2 = r;
        xuong: while (r2 + 1 < nR) {
          for (let k = c; k <= c2; k++) if (da[r2 + 1][k] || coNgang(r2 + 1, gx(k))) break xuong;
          for (let k = c; k < c2; k++) if (coDoc(k + 1, gy(r2 + 1))) break xuong;
          r2++;
        }
        const e = { r, c, gopHang: r2 - r + 1, gopCot: c2 - c + 1, x0: xs[c], x1: xs[c2 + 1], y0: ys[r], y1: ys[r2 + 1], chu: [] };
        for (let i = r; i <= r2; i++) for (let k = c; k <= c2; k++) da[i][k] = e;
        o.push(e);
      }
    bang.push({ xs, ys, o, x0: xs[0], x1: xs[nC], y0: ys[0], y1: ys[nR] });
  }
  // bảng lồng trong bảng khác: chỉ giữ bảng ngoài
  return bang.filter((b) => !bang.some((k) => k !== b && k.x0 <= b.x0 + 1 && k.x1 >= b.x1 - 1 && k.y0 <= b.y0 + 1 && k.y1 >= b.y1 - 1)).sort((a, b) => a.y0 - b.y0);
}

// ---------------------------------------------------------------- đoạn văn

function noiChu(cacCum) {
  /** @type {any[]} */
  const chay = [];
  let truoc = null;
  for (const s of cacCum) {
    for (const c of s.chu) {
      const cuoi = chay[chay.length - 1];
      let t = c.t;
      if (truoc) {
        const cungDong = truoc.y0 === s.y;
        const can = !cungDong || c.x0 - truoc.x1 > 0.14 * c.co;
        if (can && !/\s$/.test(cuoi.t) && !/^\s/.test(t)) t = ' ' + t;
      } else t = t.replace(/^\s+/, '');
      const giong = cuoi && !!cuoi.dam === !!c.dam && !!cuoi.ng === !!c.ng && !!cuoi.gach === !!c.gach && Math.abs(cuoi.co - c.co) < 0.6 && cuoi.font === c.font && cuoi.mau === c.mau;
      if (giong || (cuoi && !t.trim())) cuoi.t += t;
      else chay.push({ t, dam: !!c.dam, ng: !!c.ng, gach: !!c.gach, co: c.co, font: c.font, mau: c.mau, gian: c.gian });
      truoc = { x1: c.x1, y0: s.y };
    }
  }
  if (chay.length) chay[chay.length - 1].t = chay[chay.length - 1].t.replace(/\s+$/, '');
  return chay.map((c) => ({ ...c, t: c.t.replace(/\s+/g, ' ') })).filter((c) => c.t);
}
const chuoi = (s) => s.chu.map((c) => c.t).join(' ').trim();
const rongTuDau = (s) => {
  const c = s.chu.find((k) => k.t.trim());
  const t = c.t.trim();
  const tu = t.split(/\s/)[0];
  return ((c.x1 - c.x0) * tu.length) / t.length;
};
const damHet = (s) => s.chu.every((c) => c.dam || !c.t.trim());

/**
 * Gom các dòng của một cột thành đoạn.
 * @param {any[]} dong mỗi dòng là một cụm chữ
 * @param {number} L mép trái cột @param {number} R mép phải cột
 * @param {number|null} dinh mép trên của cột, để tính khoảng cách trước đoạn đầu
 */
export function gomDoan(dong, L, R, dinh = null, { trongO = false } = {}) {
  if (!dong.length) return [];
  const cach = [];
  for (let i = 1; i < dong.length; i++) {
    const k = (dong[i].y - dong[i - 1].y) / Math.max(dong[i].co, dong[i - 1].co);
    if (k > 0.8 && k < 2.6) cach.push(k);
  }
  // khoảng cách dòng trong đoạn: lấy phần tư nhỏ, vì phần lớn hơn đã cộng khoảng cách đoạn
  cach.sort((a, b) => a - b);
  const thuong = cach.length ? cach[cach.length >> 2] : 1.2;
  const mepPhai = Math.max(...dong.map((d) => d.x1));
  const mepTrai = Math.min(...dong.map((d) => d.x0));
  const W = R - L;
  const laGiua = (d) => Math.abs((d.x0 + d.x1) / 2 - (L + R) / 2) < Math.max(0.6 * d.co, 0.012 * W) && d.x0 - L > 0.8 * d.co && R - d.x1 > 0.8 * d.co;

  const doan = [];
  let p = [dong[0]];
  for (let i = 1; i < dong.length; i++) {
    const a = dong[i - 1];
    const b = dong[i];
    const co = Math.max(a.co, b.co);
    const k = (b.y - a.y) / co;
    const giuaCa = laGiua(a) && laGiua(b);
    // Trang chụp có thể còn hơi xiên: mép phải lấy theo các dòng lân cận.
    const mepGan = Math.max(...dong.slice(Math.max(0, i - 5), i + 5).map((d) => d.x1));
    const mepXet = mepPhai - mepGan < 0.05 * W ? mepGan : mepPhai;
    const cho = giuaCa ? 2 * Math.min(R - a.x1, a.x0 - L) : (trongO ? Math.min(R, Math.max(mepPhai, R - 6)) : mepXet) - a.x1;
    const vua = rongTuDau(b) + 0.3 * co < cho - 0.25 * co; // chữ đầu dòng sau vẫn vừa dòng trước: đã xuống dòng thật
    const tach =
      k > thuong * 1.2 + 0.05 ||
      Math.abs(a.co - b.co) > 0.13 * co ||
      damHet(a) !== damHet(b) ||
      DAU_MUC.test(chuoi(b)) ||
      vua ||
      (laGiua(a) !== laGiua(b) && !giuaCa && (laGiua(a) ? b.x0 < a.x0 - 1 && a.x1 < mepPhai - 2 * co : false)) ||
      (!giuaCa && b.x0 - a.x0 > 0.9 * co && p.length > 1);
    if (tach) doan.push(p), (p = [b]);
    else p.push(b);
  }
  doan.push(p);

  // đoạn một dòng không tự cho biết khoảng cách dòng: mượn của các đoạn nhiều dòng
  const nhieu = doan.filter((d) => d.length > 1).map((d) => (d[d.length - 1].y - d[0].y) / (d.length - 1) / d[0].co);
  const chung = Math.min(nhieu.length ? giua(nhieu) : 1.2, thuong);
  const soDay = dong.filter((d) => mepPhai - d.x1 < 0.25 * d.co).length;
  let cuoi = null;
  return doan.map((ds) => {
    const co = giua(ds.map((d) => d.co));
    const kc = [];
    for (let i = 1; i < ds.length; i++) kc.push(ds[i].y - ds[i - 1].y);
    const buoc = giua(kc) || chung * co;
    const x0 = ds[0].x0;
    const conLai = ds.slice(1);
    const giuaHet = ds.every(laGiua) && (ds.length === 1 || Math.max(...ds.map((d) => d.x0)) - Math.min(...ds.map((d) => d.x0)) > 0.4 * co || !conLai.length);
    let can = 'trai';
    let thutTrai = 0;
    let thutDau = 0;
    if (giuaHet) can = 'giua';
    else if (ds.every((d) => R - d.x1 < 0.6 * d.co && d.x0 - L > 0.3 * W)) can = 'phai';
    else {
      const trai = conLai.length ? Math.min(...conLai.map((d) => d.x0)) : null;
      if (trai !== null) {
        thutTrai = trai - L;
        thutDau = x0 - trai;
        const den = ds.slice(0, -1).every((d) => mepPhai - d.x1 < 0.45 * d.co);
        if (den && ds.length > 1 && soDay > 1 && !trongO) can = 'deu';
      } else if (x0 - L < 4.5 * co) thutDau = x0 - L;
      else thutTrai = x0 - L;
      if (Math.abs(thutTrai) < 1.5) thutTrai = 0;
      if (Math.abs(thutDau) < 1.5) thutDau = 0;
    }
    // Dấu đầu dòng cách chữ một khoảng: dùng tab, để dòng sau thẳng với chữ.
    let chu = null;
    if (can === 'trai' || can === 'deu') {
      const [m, ...sau] = ds[0].chu.filter((c) => c.t.trim());
      if (sau.length && DAU_MUC.test(m.t.trim()) && !/\s/.test(m.t.trim()) && sau[0].x0 - m.x1 > 0.45 * co) {
        const x = sau[0].x0 - L;
        if (!conLai.length || Math.abs(thutTrai - x) < 0.6 * co) {
          thutTrai = x;
          thutDau = x0 - L - x;
        }
        chu = [...noiChu([{ ...ds[0], chu: [m] }]), { tab: true, t: '', x }, ...noiChu([{ ...ds[0], chu: sau }, ...conLai])];
      }
    }
    const dau = ds[0].y - buoc; // chân của dòng tưởng tượng phía trên
    let truoc = 0;
    if (cuoi !== null) truoc = dau - cuoi;
    else if (dinh !== null) truoc = ds[0].y - 0.93 * co - dinh;
    cuoi = ds[ds.length - 1].y;
    return { loai: 'doan', can, thutTrai, thutDau, truoc: Math.max(0, truoc), gianDong: buoc / co, co, chu: chu ?? noiChu(ds), y0: ds[0].tren, y1: ds[ds.length - 1].duoi, mepTrai };
  });
}

/** Các dòng trong một ô: mỗi dòng nối mọi cụm lại. */
function dongTrongO(chu) {
  return gomDong(chu).map((cs) => ({ chu: cs.flatMap((s) => s.chu), x0: cs[0].x0, x1: cs[cs.length - 1].x1, y: cs[0].y, co: cs[0].co, tren: cs[0].tren, duoi: cs[0].duoi }));
}

// ---------------------------------------------------------------- phần chia cột không kẻ

const hopKhoang = (ks) => {
  const s = ks.map((k) => [...k]).sort((a, b) => a[0] - b[0]);
  const ra = [];
  for (const k of s) {
    const c = ra[ra.length - 1];
    if (c && k[0] <= c[1]) c[1] = Math.max(c[1], k[1]);
    else ra.push(k);
  }
  return ra;
};
function timCot(cacCum, he) {
  const ra = [];
  for (const k of hopKhoang(cacCum.map((s) => [s.x0, s.x1]))) {
    const c = ra[ra.length - 1];
    if (c && k[0] - c[1] < he) c[1] = k[1];
    else ra.push(k);
  }
  return ra;
}

function thuChiaCot(dong, i) {
  const chong = (a, b) => Math.min(...b.map((s) => s.tren)) < Math.max(...a.map((s) => s.duoi)) - 0.35 * a[0].co;
  const d = dong[i];
  if (d.length < 2 && !(dong[i + 1] && chong(d, dong[i + 1]))) return null;
  const co = d[0].co;
  const he = 0.9 * co;
  let cs = [...d];
  let n = 1;
  if (d.length < 2) {
    cs.push(...dong[i + 1]);
    n = 2;
  }
  if (timCot(cs, he).length < 2) return null;
  while (i + n < dong.length) {
    const s = dong[i + n];
    const thu = timCot([...cs, ...s], he);
    if (thu.length < 2) break;
    const cu = timCot(cs, he);
    if (thu.length < cu.length && cs.length >= 2 * cu.length) break;
    const day = Math.max(...cs.map((k) => k.duoi));
    const khoang = Math.min(...s.map((k) => k.tren)) - day;
    const dongTruoc = dong[i + n - 1];
    if (s.length >= 2 || chong(dongTruoc, s)) {
      if (khoang > 3.5 * co) break;
    } else {
      const k = s[0];
      const cot = cu.findIndex((c) => k.x1 > c[0] - 0.5 * co && k.x0 < c[1] + 0.5 * co);
      const tren = cot >= 0 ? cs.filter((e) => e.x1 > cu[cot][0] - 1 && e.x0 < cu[cot][1] + 1).pop() : null;
      if (!tren) break;
      const giuaKhop = Math.abs((k.x0 + k.x1) / 2 - (tren.x0 + tren.x1) / 2) < 1.2 * co;
      const traiKhop = Math.abs(k.x0 - tren.x0) < 0.5 * co;
      if (!((giuaKhop && khoang < 11 * co) || (traiKhop && khoang < 0.75 * co))) break;
      // tên người ký thường cách xa phía dưới, còn đoạn văn thường thì không ở giữa cột
      if (khoang > 3 * co && (k.x1 - k.x0 > 22 * co || cot === 0 && cu.length === 2 && k.x0 < cu[0][0] + 1)) break;
    }
    cs.push(...s);
    n++;
  }
  return { n, cum: cs, cot: timCot(cs, he) };
}

function dungCot(b, L, R, dinh) {
  const { cum: cs, cot } = b;
  // ranh giới cột: giữa khe, rồi xê dịch để tâm cột trùng tâm chữ
  const ranh = [L];
  for (let i = 1; i < cot.length; i++) ranh.push((cot[i - 1][1] + cot[i][0]) / 2);
  ranh.push(Math.max(R, cot[cot.length - 1][1]));
  const theoCot = cot.map((c) => cs.filter((s) => s.x0 >= c[0] - 0.01 && s.x1 <= c[1] + 0.01).sort((a, b) => a.y - b.y || a.x0 - b.x0));
  const tam = theoCot.map((ds) => {
    if (ds.length < 2) return null;
    const t = ds.map((s) => (s.x0 + s.x1) / 2);
    const lech = Math.max(...t) - Math.min(...t);
    const lechTrai = Math.max(...ds.map((s) => s.x0)) - Math.min(...ds.map((s) => s.x0));
    return lech < 1.4 * ds[0].co && lechTrai > 1 ? giua(t) : null;
  });
  if (cot.length === 2) {
    const goiY = [];
    if (tam[0] !== null) goiY.push(2 * tam[0] - L);
    if (tam[1] !== null) goiY.push(2 * tam[1] - ranh[2]);
    if (goiY.length) ranh[1] = Math.max(cot[0][1] + 1, Math.min(cot[1][0] - 1, goiY.reduce((a, b) => a + b) / goiY.length));
  }
  const nhieuHang = cot.length >= 3;
  const dem = 0;
  const oCot = (ds, c, tren) => {
    let [a, b2] = [ranh[c], ranh[c + 1]];
    if (tam[c] !== null) {
      // cột căn giữa: xét căn giữa theo tâm thật của chữ
      const nua = Math.min(tam[c] - a, b2 - tam[c]);
      const ra = gomDoan(dongNoi(ds), tam[c] - nua, tam[c] + nua, tren, { trongO: true });
      ra.forEach((d) => ((d.can = 'giua'), (d.thutDau = d.thutTrai = 0)));
      return ra;
    }
    return gomDoan(dongNoi(ds), a + dem, b2 - dem, tren, { trongO: true });
  };
  const rongCot = ranh.slice(1).map((x, i) => x - ranh[i]);
  const y0 = Math.min(...cs.map((s) => s.tren));
  const y1 = Math.max(...cs.map((s) => s.duoi));
  let hang;
  if (nhieuHang) {
    // nhiều cột không kẻ: mỗi dòng chữ là một hàng của bảng
    const nhom = [];
    for (const s of [...cs].sort((a, b) => a.y - b.y)) {
      const h = nhom[nhom.length - 1];
      if (h && s.y - h[0].y < 0.5 * s.co) h.push(s);
      else nhom.push([s]);
    }
    let truoc = y0;
    hang = nhom.map((h) => {
      const tren = Math.min(...h.map((s) => s.tren));
      const o = cot.map((_, c) => ({ doan: oCot(theoCot[c].filter((s) => h.includes(s)), c, Math.min(truoc, tren)), gopCot: 1, gopHang: 1 }));
      truoc = Math.max(...h.map((s) => s.duoi));
      return { o };
    });
  } else hang = [{ o: cot.map((_, c) => ({ doan: oCot(theoCot[c], c, y0), gopCot: 1, gopHang: 1 })) }];
  return { loai: 'bang', vien: false, x: L, cot: rongCot, hang, y0, y1, truoc: dinh };
}
function dongNoi(ds) {
  const ra = [];
  for (const s of ds) {
    const c = ra[ra.length - 1];
    if (c && Math.abs(c.y - s.y) < 0.35 * s.co) (c.chu = [...c.chu, ...s.chu]), (c.x1 = s.x1);
    else ra.push({ ...s });
  }
  return ra;
}

// ---------------------------------------------------------------- hình vẽ, tranh ảnh

/**
 * Xếp từng hình vào chỗ: hình có chữ chạy bên cạnh thì chữ bao quanh, hình đứng riêng thì thành một khối.
 * Những dòng bị hình đẩy vào được trả về mép cột (sửa thẳng trên dong), để nối thành đoạn liền như trong sách:
 * lúc mở bằng Word, chính cái hình sẽ lại đẩy chữ vào.
 */
function xepHinh(hinh, dong, L, R) {
  const cum = () => dong.flat();
  return [...hinh]
    .sort((a, b) => a.y0 - b.y0)
    .map((h) => {
      const co = giua(cum().map((s) => s.co)) || 12;
      // Chú thích: chữ ngắn nằm ngay dưới hình, gọn trong bề ngang của hình.
      const duoiHinh = cum().filter((s) => {
        const g = (s.x0 + s.x1) / 2;
        return s.tren > h.y1 - 0.6 * co && s.tren < h.y1 + 1.9 * co && g > h.x0 - co && g < h.x1 + co && s.x1 - s.x0 < Math.max(1.5 * (h.x1 - h.x0), 7 * co);
      });
      const canh = (s) => s.duoi > h.y0 + 0.2 * co && s.tren < h.y1 - 0.2 * co;
      const benPhai = cum().filter((s) => canh(s) && s.x0 > h.x1 - co);
      const benTrai = cum().filter((s) => canh(s) && s.x1 < h.x0 + co);
      const ben = benPhai.length > benTrai.length ? 'trai' : benTrai.length ? 'phai' : null;
      const chuThich = duoiHinh.filter((s) => ben || /^\W*(h|hình|ảnh|hinh|fig|sơ đồ|biểu|tranh|bản đồ)\b/iu.test(chuoi(s)) || s.x1 - s.x0 < 0.9 * (h.x1 - h.x0));
      if (chuThich.length) for (const d of dong) for (let i = d.length - 1; i >= 0; i--) if (chuThich.includes(d[i])) d.splice(i, 1);
      let yBao = h.y0; // chữ bắt đầu bao quanh từ đây
      const y1 = Math.max(h.y1, ...chuThich.map((s) => s.duoi));
      if (ben) {
        const canhHinh = (s) => (ben === 'trai' ? s.x0 > h.x1 - co : s.x1 < h.x0 + co);
        const ke = cum().filter((s) => s.duoi > h.y0 + 0.2 * co && s.tren < y1 - 0.1 * co && canhHinh(s));
        const mepKe = ben === 'trai' ? Math.min(...ke.map((s) => s.x0)) : Math.max(...ke.map((s) => s.x1));
        // Dòng sát trên, sát dưới hình cũng thụt theo thì thuộc phần bao quanh.
        for (let them = true; them; ) {
          them = false;
          const [a, b] = [Math.min(...ke.map((s) => s.y)), Math.max(...ke.map((s) => s.y))];
          for (const s of cum())
            if (!ke.includes(s) && canhHinh(s) && ((s.y < a && a - s.y < 2 * co) || (s.y > b && s.y - b < 2 * co)) && (ben === 'trai' ? s.x0 > mepKe - co && s.x0 < mepKe + 4 * co : s.x1 < mepKe + co && s.x1 > mepKe - 3 * co)) ke.push(s), (them = true);
        }
        yBao = Math.min(h.y0, ...ke.map((s) => s.tren));
        if (ben === 'trai') {
          const mep = Math.min(...ke.map((s) => s.x0));
          for (const s of ke) s.x0 = L + (s.x0 - mep);
        } else {
          const mep = Math.max(...ke.map((s) => s.x1));
          const phai = Math.max(...cum().filter((s) => !ke.includes(s)).map((s) => s.x1), mep);
          for (const s of ke) s.x1 = phai + (s.x1 - mep);
        }
      }
      const g = (h.x0 + h.x1) / 2;
      const can = Math.abs(g - (L + R) / 2) < 0.08 * (R - L) ? 'giua' : g < (L + R) / 2 ? 'trai' : 'phai';
      return { loai: 'hinh', quanh: ben, can, mep: ben === 'trai' ? L : ben === 'phai' ? R : null, x: h.x0, y: h.y0, w: h.x1 - h.x0, h: h.y1 - h.y0, kieu: h.kieu, byte: h.byte, y0: yBao, y1, hoTren: h.y0 - yBao, chuThich: chuThich.sort((a, b) => a.y - b.y).map((s) => ({ chu: noiChu([s]), co: s.co })) };
    });
}

// ---------------------------------------------------------------- cả trang

/**
 * @param {Trang} trang
 * @param {{trai:number, phai:number}} le
 * @returns {{khoi:any[]}}
 */
export function dungTrang(trang, le = timLe([trang])) {
  const L = le.trai;
  const R = le.phai;
  const bang = timBang(trang);
  const ngoai = [];
  for (const c of trang.chu) {
    if (!c.t.trim()) continue;
    const x = (c.x0 + c.x1) / 2;
    const y = c.y - 0.3 * c.co;
    const b = bang.find((k) => x > k.x0 - 2 && x < k.x1 + 2 && y > k.y0 - 2 && y < k.y1 + 2);
    if (!b) ngoai.push(c);
    else {
      let gan = null;
      let xa = Infinity;
      for (const o of b.o) {
        const d = Math.max(o.x0 - x, 0, x - o.x1) + Math.max(o.y0 - y, 0, y - o.y1);
        if (d < xa) (xa = d), (gan = o);
      }
      gan.chu.push(c);
    }
  }
  // Đường kẻ ngắn ngay dưới chữ là gạch chân.
  for (const h of trang.ngang) {
    if (bang.some((b) => h.y > b.y0 - 3 && h.y < b.y1 + 3 && h.x1 > b.x0 && h.x0 < b.x1)) continue;
    for (const c of ngoai) if (h.y - c.y > 0.05 * c.co && h.y - c.y < 0.42 * c.co && Math.min(h.x1, c.x1) - Math.max(h.x0, c.x0) > 0.7 * (c.x1 - c.x0)) c.gach = true;
  }

  let dong = gomDong(ngoai);
  const hinh = xepHinh(trang.hinh || [], dong, L, R);
  dong = dong.filter((d) => d.length);
  const khoi = [];
  const noi = []; // hình có chữ bao quanh
  let day = null; // chân của dòng chữ hoặc mép dưới của khối trước
  let cho = [];
  const xa = () => {
    if (!cho.length) return;
    const ds = gomDoan(cho, L, R, day);
    khoi.push(...ds);
    day = Math.max(...cho.map((d) => d.duoi));
    cho = [];
  };
  let kb = 0;
  const dat = [...bang, ...hinh].sort((a, b) => a.y0 - b.y0); // bảng và hình, theo thứ tự từ trên xuống
  const datBang = (toi) => {
    while (kb < dat.length && dat[kb].y0 < toi) {
      const b = dat[kb++];
      if (b.loai === 'hinh' && b.quanh) {
        // Hình có chữ bao quanh không cắt đứt đoạn văn: gắn vào đoạn đang chạy ở độ cao đó.
        noi.push(b);
        continue;
      }
      xa();
      if (b.loai === 'hinh') {
        khoi.push({ ...b, truoc: Math.max(0, b.y0 - (day ?? b.y0)) });
        day = b.y1;
        continue;
      }
      const hang = Array.from({ length: b.ys.length - 1 }, (_, r) => ({
        cao: b.ys[r + 1] - b.ys[r],
        o: b.o.filter((o) => o.r === r).map((o) => ({ gopCot: o.gopCot, gopHang: o.gopHang, cot: o.c, ...canO(o) })),
      }));
      khoi.push({ loai: 'bang', vien: true, x: b.x0, cot: b.xs.slice(1).map((x, i) => x - b.xs[i]), hang, y0: b.y0, y1: b.y1, truoc: Math.max(0, b.y0 - (day ?? b.y0)) });
      day = b.y1;
    }
  };
  for (let i = 0; i < dong.length; ) {
    datBang(dong[i][0].tren + 2);
    const gioiHan = dat.slice(kb).find((b) => !b.quanh)?.y0 ?? Infinity;
    const phan = dong.slice(i).filter((d) => d[0].tren < gioiHan);
    let c = thuChiaCot(phan, 0);
    // Một dòng của đoạn văn bị hở ở giữa (chữ mờ đọc sót) thì vẫn là dòng văn, không phải hai cột.
    const truocNo = cho[cho.length - 1];
    if (c && c.n === 1 && c.cot.length === 2 && truocNo) {
      const [d, sau] = [dong[i], dong[i + 1]];
      const [x0, x1] = [d[0].x0, d[d.length - 1].x1];
      const deu = (k) => k && Math.abs(k.x0 - x0) < 1.5 * k.co && Math.abs(k.x1 - x1) < 2 * k.co;
      if (d[0].y - truocNo.y < 2 * truocNo.co && c.cot[1][0] - c.cot[0][1] < 6 * d[0].co && (deu(truocNo) || (sau?.length === 1 && deu(sau[0])))) c = null;
    }
    if (c) {
      if (c.n === 1 && c.cum.length === c.cot.length) {
        // một dòng lẻ có khoảng cách xa: giữ là đoạn văn, dùng dấu tab
        const s = c.cum;
        xa();
        const co = s[0].co;
        const chu = s.flatMap((k, j) => [...(j ? [{ tab: true, t: '', x: k.x0 - L }] : []), ...noiChu([k])]);
        khoi.push({ loai: 'doan', can: 'trai', thutTrai: 0, thutDau: s[0].x0 - L > 1.5 ? s[0].x0 - L : 0, truoc: Math.max(0, day === null ? 0 : s[0].tren - day - 0.1 * co), gianDong: 1.2, co, chu, y0: s[0].tren, y1: s[0].duoi });
        day = s[0].duoi;
      } else {
        xa();
        const y0 = Math.min(...c.cum.map((s) => s.tren));
        const b = dungCot(c, L, R, day === null ? 0 : Math.max(0, y0 - day));
        khoi.push(b);
        day = b.y1;
      }
      i += c.n;
    } else {
      const d = dong[i++];
      cho.push(d.length === 1 ? d[0] : { ...d[0], chu: d.flatMap((s) => s.chu), x1: d[d.length - 1].x1 });
    }
  }
  xa();
  datBang(Infinity);
  for (const b of noi) {
    let i = khoi.findIndex((k) => k.loai === 'doan' && k.y1 > b.y0 + 2);
    if (i < 0) i = khoi.length - 1;
    // neo theo đoạn văn, để chữ dài ngắn hơn bản gốc thì hình vẫn đi cùng đoạn của nó
    b.lech = i >= 0 ? b.y0 - khoi[i].y0 : 0;
    khoi.splice(Math.max(0, i), 0, b);
  }
  return { khoi };
}

function canO(o) {
  const ds = dongTrongO(o.chu);
  if (!ds.length) return { doan: [], doc: 'top' };
  const dem = 5.4; // lề trong ô mặc định của Word
  const doan = gomDoan(ds, o.x0 + dem, o.x1 - dem, null, { trongO: true });
  doan[0].truoc = 0;
  const tren = ds[0].tren - o.y0;
  const duoi = o.y1 - ds[ds.length - 1].duoi;
  const giuaO = o.y1 - o.y0 > ds.length * 1.9 * ds[0].co && Math.abs(tren - duoi) < 0.35 * (o.y1 - o.y0) && tren > 0.6 * ds[0].co;
  return { doan, doc: giuaO ? 'center' : 'top' };
}

const laSo = (d) => /^[-–\s]*\d{1,4}[-–\s]*$/.test(d.flatMap((s) => s.chu).map((c) => c.t).join(' '));

/**
 * Tách đầu trang, chân trang: dòng lặp lại ở cùng chỗ trên nhiều trang, hoặc số trang đứng một mình.
 * Sửa thẳng trang.chu. Trả về chữ của đầu trang và chân trang (đã thay số trang bằng {trang}).
 */
export function tachDauChan(cacTrang) {
  // Sách chụp từ giữa quyển: trang đầu tiên có thể mang số 189. Số in trên các trang phải tăng đều mới tin.
  const lechs = cacTrang.flatMap((t, i) =>
    gomDong(t.chu)
      .filter((d) => d[0].y < 0.075 * t.cao || d[0].y > 0.88 * t.cao)
      .map((d) => /^[-–\s]*(\d{1,4})[-–\s]*$/.exec(d.flatMap((s) => s.chu).map((c) => c.t).join(' ')))
      .filter(Boolean)
      .map((m) => +m[1] - i),
  );
  const lech = lechs.length && lechs.every((v) => v === lechs[0]) && lechs[0] > 0 ? lechs[0] : 1;
  const ra = { dau: null, chan: null, batDau: lech };
  for (const ben of ['dau', 'chan']) {
    const dem = new Map();
    const ung = cacTrang.map((t, i) => {
      const ds = gomDong(t.chu).filter((d) => (ben === 'dau' ? d[0].y < 0.075 * t.cao : d[0].y > 0.915 * t.cao || (d[0].y > 0.85 * t.cao && laSo(d))));
      return ds.map((d) => {
        const chu = d.flatMap((s) => s.chu);
        const s = chu.map((c) => c.t.trim()).filter(Boolean).join(' ');
        const so = s.replace(/\d+/g, (n) => (+n === i + lech ? '{trang}' : n));
        // Số trang tăng đều thì để Word tự đánh số; chụp lẻ tẻ (189 rồi 175) thì giữ nguyên số in.
        const mot = /^[-–\s]*(trang\s*)?\d{1,4}(\s*\/\s*\d+)?[-–\s]*$/iu.test(s) && +/\d+/.exec(s)[0] === i + lech;
        // cùng một dòng có thể lặp y nguyên, hoặc chỉ khác số trang
        const khoa = [...new Set([mot ? s.replace(/\d+/, '{trang}') : so, s])];
        const e = { chu, khoa, mot, x0: d[0].x0, x1: d[d.length - 1].x1, co: d[0].co, rong: t.rong };
        khoa.forEach((k) => dem.set(k, (dem.get(k) || 0) + 1));
        return e;
      });
    });
    const can = Math.max(2, Math.ceil(cacTrang.length * 0.5));
    const giu = [];
    ung.forEach((ds, i) => {
      for (const e of ds) {
        const mau = e.khoa.find((k) => dem.get(k) >= can) ?? (e.mot && ben === 'chan' ? e.khoa[0] : null);
        if (mau === null) continue;
        const bo = new Set(e.chu);
        cacTrang[i].chu = cacTrang[i].chu.filter((c) => !bo.has(c));
        if (!giu.some((g) => g.mau === mau)) giu.push({ ...e, mau });
      }
    });
    if (giu.length)
      ra[ben] = giu.map((e) => {
        const t = (e.x0 + e.x1) / 2 / e.rong;
        const c = e.chu.find((k) => k.t.trim());
        return { t: e.mau, co: e.co, dam: c.dam, ng: c.ng, font: c.font, can: Math.abs(t - 0.5) < 0.06 ? 'giua' : t > 0.6 ? 'phai' : 'trai' };
      });
  }
  return ra;
}
