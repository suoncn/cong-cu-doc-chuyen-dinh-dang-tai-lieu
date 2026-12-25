// Ghi các khối đã dựng thành tệp .docx.
import { dungTrang, tachDauChan, timLe } from './dung-trang.js';

const DXA = 20;
const dxa = (pt) => Math.round(pt * DXA);

/** Đổi tên phông trong PDF về phông có sẵn trong Word. */
export function tenPhong(f = '') {
  const s = f.replace(/^[A-Z]{6}\+/, '').toLowerCase().replace(/[\s_-]/g, '');
  if (/arial|helvetica|liberationsans|arimo/.test(s)) return 'Arial';
  if (/calibri|carlito/.test(s)) return 'Calibri';
  if (/cambria|caladea/.test(s)) return 'Cambria';
  if (/courier|liberationmono|cousine/.test(s)) return 'Courier New';
  if (/tahoma/.test(s)) return 'Tahoma';
  if (/verdana/.test(s)) return 'Verdana';
  if (/segoe/.test(s)) return 'Segoe UI';
  if (/roboto/.test(s)) return 'Roboto';
  if (/opensans/.test(s)) return 'Open Sans';
  if (/sans/.test(s) && !/times|serif/.test(s)) return 'Arial';
  return 'Times New Roman';
}

/**
 * @param {import('./dung-trang.js').Trang[]} cacTrang
 * @returns {Promise<Blob>}
 */
export async function xuatWord(cacTrang) {
  const D = await import('docx');
  const {
    AlignmentType, BorderStyle, Document, Footer, FrameAnchorType, FrameWrap, Header, HeightRule, HorizontalPositionRelativeFrom, ImageRun, LineRuleType, Packer,
    PageNumber, PageOrientation, Paragraph, TabStopType, Table, TableCell, TableLayoutType, TableRow, TextRun, TextWrappingType,
    VerticalAlign, VerticalPositionRelativeFrom, WidthType,
  } = D;
  const CAN = { trai: AlignmentType.LEFT, giua: AlignmentType.CENTER, phai: AlignmentType.RIGHT, deu: AlignmentType.JUSTIFIED };
  const KHONG = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const KE = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const kieu = (c) => ({
    bold: c.dam || undefined,
    italics: c.ng || undefined,
    underline: c.gach ? {} : undefined,
    size: Math.max(2, Math.round(c.co * 2)),
    characterSpacing: c.gian ? Math.round(c.gian * 20) : undefined,
    font: tenPhong(c.font),
    color: c.mau && c.mau !== '#000000' ? c.mau.slice(1) : undefined,
  });
  // Cỡ chữ PDF hay lẻ (12,96): đưa về nửa điểm gần nhất.
  const doanVan = (d, them = {}, dau = []) =>
    new Paragraph({
      alignment: CAN[d.can],
      indent: d.thutTrai || d.thutDau ? { left: dxa(Math.max(0, d.thutTrai)), ...(d.thutDau >= 0 ? { firstLine: dxa(d.thutDau) } : { hanging: dxa(-d.thutDau) }) } : undefined,
      spacing: { before: dxa(Math.min(d.truoc, 260)), after: 0, line: Math.round(240 * Math.max(0.95, Math.min(3, d.gianDong / 1.15))), lineRule: LineRuleType.AUTO },
      tabStops: d.chu.filter((c) => c.tab).map((c) => ({ type: TabStopType.LEFT, position: dxa(c.x) })),
      children: [...dau, ...d.chu.map((c) => (c.tab ? new TextRun({ text: '\t' }) : new TextRun({ text: c.t, ...kieu(c) })))],
      ...them,
    });
  const trong = (them = {}, dau = []) => new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [...dau, new TextRun({ text: '', size: 2 })], ...them });

  /** Hình cắt từ trang. Có chữ bao quanh thì đặt trong khung đứng yên trên trang, chú thích nằm cùng khung. */
  const hinhWord = (k) => {
    const anh = new ImageRun({ type: k.kieu, data: k.byte, transformation: { width: Math.round(k.w * (96 / 72)), height: Math.round(k.h * (96 / 72)) } });
    const khung = k.quanh
      ? {
          frame: {
            type: 'absolute',
            // Khung kéo ra tận lề, để chữ không chui vào khe giữa lề và hình.
            position: { x: dxa(Math.min(k.x, k.mep)), y: Math.max(1, dxa(k.lech)) },
            width: dxa(Math.max(k.x + k.w, k.mep) - Math.min(k.x, k.mep)),
            height: 0,
            anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.TEXT },
            wrap: FrameWrap.AROUND,
            space: { horizontal: 160, vertical: 0 },
          },
        }
      : {};
    const giua = { alignment: k.quanh ? AlignmentType.CENTER : CAN[k.can], ...khung };
    return [
      new Paragraph({ ...giua, spacing: { before: k.quanh ? dxa(Math.max(0, k.hoTren)) : dxa(Math.min(k.truoc || 0, 200)), after: 0 }, children: [anh] }),
      ...k.chuThich.map((c) => new Paragraph({ ...giua, spacing: { before: 40, after: 0 }, children: c.chu.map((x) => new TextRun({ text: x.t, ...kieu(x) })) })),
    ];
  };

  const bangWord = (b, L) => {
    const vien = b.vien ? KE : KHONG;
    return new Table({
      layout: TableLayoutType.FIXED,
      width: { size: dxa(b.cot.reduce((x, y) => x + y, 0)), type: WidthType.DXA },
      columnWidths: b.cot.map(dxa),
      indent: { size: dxa(b.x - L), type: WidthType.DXA },
      borders: { top: vien, bottom: vien, left: vien, right: vien, insideHorizontal: vien, insideVertical: vien },
      margins: b.vien ? { left: 108, right: 108, top: 0, bottom: 0, marginUnitType: WidthType.DXA } : { left: 0, right: 0, top: 0, bottom: 0, marginUnitType: WidthType.DXA },
      rows: b.hang.map((h) => {
        let c = 0;
        return new TableRow({
          cantSplit: true,
          height: h.cao ? { value: dxa(h.cao), rule: HeightRule.ATLEAST } : undefined,
          children: h.o.map((o) => {
            const cot = o.cot ?? c;
            c = cot + o.gopCot;
            const w = b.cot.slice(cot, cot + o.gopCot).reduce((x, y) => x + y, 0);
            return new TableCell({
              width: { size: dxa(w), type: WidthType.DXA },
              columnSpan: o.gopCot > 1 ? o.gopCot : undefined,
              rowSpan: o.gopHang > 1 ? o.gopHang : undefined,
              verticalAlign: o.doc === 'center' ? VerticalAlign.CENTER : VerticalAlign.TOP,
              children: o.doan.length ? o.doan.map((d) => doanVan(d)) : [new Paragraph({ spacing: { before: 0, after: 0 } })],
            });
          }),
        });
      }),
    });
  };

  const trang = cacTrang.map((t) => ({ ...t }));
  const { dau, chan, batDau } = tachDauChan(trang);
  const dongLe = (ds) =>
    ds.map(
      (e) =>
        new Paragraph({
          alignment: CAN[e.can],
          spacing: { before: 0, after: 0 },
          children: e.t.split('{trang}').flatMap((p, i) => [...(i ? [new TextRun({ children: [PageNumber.CURRENT], ...kieu(e) })] : []), ...(p ? [new TextRun({ text: p, ...kieu(e) })] : [])]),
        }),
    );

  // Trang cùng khổ nằm chung một phần, để người dùng sửa dễ hơn.
  const phan = [];
  for (const t of trang) {
    const c = phan[phan.length - 1];
    if (c && Math.abs(c[0].rong - t.rong) < 3 && Math.abs(c[0].cao - t.cao) < 3) c.push(t);
    else phan.push([t]);
  }
  const sections = phan.map((ts, p) => {
    const { rong, cao } = ts[0];
    const le = timLe(ts);
    const dinh = ts.map((t) => Math.min(t.cao * 0.4, ...(t.hinh || []).map((h) => h.y0), ...t.chu.filter((c) => c.t.trim()).map((c) => c.y - 0.93 * c.co), ...t.ngang.filter((k) => k.x1 - k.x0 > 60).map((k) => k.y)));
    const tren = Math.max(20, Math.min(...dinh));
    const day = Math.max(...ts.flatMap((t) => t.chu.map((c) => c.y + 0.25 * c.co)), 0);
    // chừa chỗ ở cuối trang, vì Word dàn chữ có thể dài hơn bản gốc một chút
    const duoi = Math.max(chan ? 40 : 24, Math.min(57, (cao - day) * 0.6));
    const con = [];
    ts.forEach((t, i) => {
      const { khoi } = dungTrang(t, le);
      khoi.forEach((k) => k.truoc > 60 && (k.truoc = 60 + (k.truoc - 60) * 0.9)); // khoảng trống lớn: bớt chút để không tràn trang
      const neo = (t.anh || []).map((a) => {
        const nen = !!a.nen;
        return new ImageRun({
          type: a.kieu,
          data: a.byte,
          transformation: { width: Math.round((a.x1 - a.x0) * (96 / 72)), height: Math.round((a.y1 - a.y0) * (96 / 72)) },
          floating: {
            horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: Math.round(a.x0 * 12700) },
            verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: Math.round(a.y0 * 12700) },
            wrap: { type: TextWrappingType.NONE },
            behindDocument: nen || undefined,
            allowOverlap: true,
          },
        });
      });
      const sangTrang = i > 0;
      if (sangTrang || neo.length) {
        // đoạn tí hon: mang dấu ngắt trang và các ảnh đặt theo toạ độ
        if (khoi[0]?.loai === 'doan') {
          khoi[0].truoc = Math.max(0, khoi[0].y0 - tren - 0.13 * khoi[0].co);
          con.push(doanVan(khoi[0], { pageBreakBefore: sangTrang }, neo));
          khoi.shift();
        } else con.push(trong({ pageBreakBefore: sangTrang }, neo));
      } else if (khoi[0]) khoi[0].truoc = 0;
      khoi.forEach((k, j) => {
        if (k.loai === 'doan') con.push(doanVan(k));
        else if (k.loai === 'hinh') con.push(...hinhWord(k));
        else {
          const kc = k.truoc;
          const truocLaBang = (j === 0 ? con.length > 0 : khoi[j - 1].loai === 'bang') || kc > 3;
          if (truocLaBang) con.push(new Paragraph({ spacing: { before: 0, after: 0, line: Math.max(20, dxa(Math.min(260, kc))), lineRule: LineRuleType.EXACT }, children: [new TextRun({ text: '', size: 2 })] }));
          con.push(bangWord(k, le.trai));
        }
      });
      if (con.length && con[con.length - 1] instanceof Table) con.push(trong());
    });
    if (!con.length) con.push(new Paragraph({}));
    const ngang = rong > cao;
    return {
      properties: {
        page: {
          size: { width: dxa(ngang ? cao : rong), height: dxa(ngang ? rong : cao), orientation: ngang ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          pageNumbers: p === 0 && batDau > 1 ? { start: batDau } : undefined,
          margin: { top: dxa(tren), bottom: dxa(duoi), left: dxa(le.trai), right: dxa(rong - le.phai), header: dxa(Math.min(20, tren / 2)), footer: dxa(20) },
        },
      },
      headers: dau ? { default: new Header({ children: dongLe(dau) }) } : undefined,
      footers: chan ? { default: new Footer({ children: dongLe(chan) }) } : undefined,
      children: con,
    };
  });
  const tl = new Document({
    creator: 'Phẳng',
    description: '',
    title: '',
    styles: { default: { document: { run: { font: 'Times New Roman', size: 26 } } } },
    sections,
  });
  return Packer.toBlob(tl);
}
