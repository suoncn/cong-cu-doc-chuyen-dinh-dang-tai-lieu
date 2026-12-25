// Đọc lại riêng những chỗ đáng ngờ: cắt từng cụm chữ, xếp thành một tờ nhỏ, đọc hai kiểu
// (dựng chữ nghiêng thành thẳng, và phóng to để nguyên), rồi trả kết quả về đúng từng chữ.
import { net, taoCanvas } from './anh.js';
import { laChuThat } from './loc-chu.js';

const NGHIENG = 0.21; // khoảng 12 độ, độ nghiêng thường gặp của chữ in nghiêng
const TOI_DA = 26;

/**
 * @param {any[]} ms hai máy đọc
 * @param {HTMLCanvasElement} c ảnh trang đã khử đường kẻ
 * @param {any[]} tu từ theo thứ tự đọc, toạ độ điểm ảnh trên c; ngo: đáng ngờ
 */
export async function docLai(ms, c, tu, td) {
  // Gom các chữ đáng ngờ kề nhau trong một dòng, lấy thêm một chữ mỗi bên cho máy có đà
  const cum = [];
  for (let i = 0; i < tu.length; i++) {
    if (!tu[i].ngo) continue;
    const cuoi = cum[cum.length - 1];
    const a = i > 0 && tu[i - 1].dong === tu[i].dong ? i - 1 : i;
    const b = tu[i + 1]?.dong === tu[i].dong ? i + 1 : i;
    if (cuoi && cuoi.b >= a - 1 && tu[cuoi.a].dong === tu[i].dong) cuoi.b = b;
    else cum.push({ a, b });
  }
  if (!cum.length) return;
  const chon = cum.slice(0, TOI_DA);
  const lam = async (m, k, xien) => {
    const hang = [];
    let y = 40;
    let rong = 0;
    for (const e of chon) {
      const ws = tu.slice(e.a, e.b + 1);
      const co = ws[0].cao;
      const x0 = Math.min(...ws.map((w) => w.x0)) - 0.5 * co;
      const x1 = Math.max(...ws.map((w) => w.x1)) + 0.5 * co;
      const y0 = Math.min(...ws.map((w) => w.y0)) - 0.25 * co;
      const y1 = Math.max(...ws.map((w) => w.y1)) + 0.25 * co;
      const h = (y1 - y0) * k;
      hang.push({ e, x0, y0, y1, y, h });
      rong = Math.max(rong, (x1 - x0) * k + xien * h);
      y += h + 0.9 * co * k;
      hang[hang.length - 1].w = x1 - x0;
    }
    const to = taoCanvas(rong + 120, y + 20);
    const g = net(to);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, to.width, to.height);
    g.imageSmoothingQuality = 'high';
    for (const r of hang) {
      g.save();
      g.beginPath();
      g.rect(0, r.y, to.width, r.h);
      g.clip();
      // xô ngang quanh giữa dòng: phần trên lùi về trái
      g.transform(k, 0, xien * k, k, 60 - xien * k * ((r.y1 - r.y0) / 2), r.y);
      g.drawImage(c, r.x0, r.y0, r.w, r.y1 - r.y0, 0, 0, r.w, r.y1 - r.y0);
      g.restore();
    }
    const kq = (await m.recognize(to, {}, { text: false, blocks: true })).data;
    for (const l of (kq.blocks || []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines)))
      for (const w of l.words) {
        const yg = (w.bbox.y0 + w.bbox.y1) / 2;
        const r = hang.find((r) => yg > r.y - 4 && yg < r.y + r.h + 4);
        if (!r) continue;
        const [x0, x1] = [r.x0 + (w.bbox.x0 - 60) / k, r.x0 + (w.bbox.x1 - 60) / k];
        const t = w.text.normalize('NFC').trim();
        if (!t) continue;
        let trung = null;
        for (let i = r.e.a; i <= r.e.b; i++) {
          const chung = Math.min(x1, tu[i].x1) - Math.max(x0, tu[i].x0);
          if (chung > 0.55 * Math.max(x1 - x0, tu[i].x1 - tu[i].x0)) trung = tu[i];
          else if (chung > 0.3 * (x1 - x0)) trung ??= false; // đè lên chữ khác mà không khớp: bỏ
        }
        if (trung) (trung.them ??= []).push({ t, tin: w.confidence });
        else if (trung === null) r.e.sot = [...(r.e.sot || []), { t, tin: w.confidence, x0, x1, y0: r.y0 + 0.25 * tu[r.e.a].cao, y1: r.y1 - 0.25 * tu[r.e.a].cao }];
      }
  };
  await Promise.all([lam(ms[1], 1, NGHIENG), lam(ms[0], 1.25, 0)]);
  // Chữ cả hai lượt đầu bỏ sót mà nay đọc được: chèn vào
  for (const e of chon.reverse())
    for (const s of (e.sot || []).sort((a, b) => b.tin - a.tin)) {
      if (!laChuThat(s.t, s.tin, td) && !(/^[:;,.]$/.test(s.t) && s.tin > 70)) continue;
      const ds = tu.filter((w) => w.dong === tu[e.a].dong);
      if (ds.some((w) => Math.min(w.x1, s.x1) - Math.max(w.x0, s.x0) > 0.2 * (s.x1 - s.x0))) continue;
      const sau = tu.findIndex((w) => w.dong === tu[e.a].dong && w.x0 > s.x0);
      const vt = sau < 0 ? tu.lastIndexOf(ds[ds.length - 1]) + 1 : sau;
      tu.splice(vt, 0, { ...tu[e.a], ...s, phu: undefined, them: undefined, ngo: false, goc: null });
    }
}
