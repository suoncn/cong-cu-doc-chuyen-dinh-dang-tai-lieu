// Chạy cả công cụ trong Chromium thật: npm run tai-nguyen && npm run test:trinh-duyet
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const goc = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mau = (t) => path.join(goc, 'test/mau', t);
const ra = path.join(goc, 'test/ra');
fs.mkdirSync(ra, { recursive: true });

const may = await createServer({ root: path.join(goc, 'thu'), configFile: path.join(goc, 'thu/vite.config.js'), server: { port: 5299 }, logLevel: 'error' });
await may.listen();
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

/** Chữ trong tệp .docx (tự mở zip, khỏi cần thư viện). */
function chuWord(tep) {
  const d = fs.readFileSync(tep);
  const cuoi = d.lastIndexOf(Buffer.from('PK\x05\x06'));
  let p = d.readUInt32LE(cuoi + 16);
  for (let i = d.readUInt16LE(cuoi + 10); i--; ) {
    const [kieu, co, n, m, k, o] = [d.readUInt16LE(p + 10), d.readUInt32LE(p + 20), d.readUInt16LE(p + 28), d.readUInt16LE(p + 30), d.readUInt16LE(p + 32), d.readUInt32LE(p + 42)];
    if (d.toString('utf8', p + 46, p + 46 + n) === 'word/document.xml') {
      const s = o + 30 + d.readUInt16LE(o + 26) + d.readUInt16LE(o + 28);
      const x = d.subarray(s, s + co);
      const xml = (kieu ? inflateRawSync(x) : x).toString('utf8');
      return { xml, chu: xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '') };
    }
    p += 46 + n + m + k;
  }
  throw new Error('không thấy word/document.xml');
}

const kq = await Promise.allSettled(
  [
    ['thong-bao.docx', (f) => assert.match(fs.readFileSync(f, 'latin1').slice(0, 8), /^%PDF-/)],
    ['thong-bao.doc', (f) => assert.match(fs.readFileSync(f, 'latin1').slice(0, 8), /^%PDF-/)],
    [
      'hop-dong.pdf',
      (f) => {
        const { xml, chu } = chuWord(f);
        assert.match(chu, /HỢP ĐỒNG THUÊ NHÀ Ở/);
        assert.match(chu, /tổng diện tích sử dụng là 96 m2, kèm theo các trang thiết bị/);
        assert.match(xml, /w:gridSpan w:val="2"/);
        assert.match(xml, /w:vMerge/);
        // chữ đậm, chữ nghiêng phải còn (pdf.js bản mới từng làm mất)
        assert.match(xml, /<w:b\/>(?:(?!<\/w:r>).)*HỢP ĐỒNG THUÊ NHÀ Ở/);
        assert.match(xml, /<w:i\/>(?:(?!<\/w:r>).)*Số: 07/);
      },
    ],
    [
      'ly-lich.pdf',
      (f) => {
        const { xml, chu } = chuWord(f);
        assert.match(chu, /LÊ MINH CHÂU/);
        assert.match(xml, /w:ascii="Arial"/);
        assert.match(xml, /<w:drawing>/);
      },
    ],
    ['ban-scan.pdf', (f) => assert.match(chuWord(f).chu, /Căn cứ Bộ luật Lao động và tình hình sản xuất kinh doanh/)],
    [
      'sach-mo.jpg', // sách mở, cong, hơi tối, có hai ngón tay, có ảnh con mèo
      (f) => {
        const { chu } = chuWord(f);
        assert.match(chu, /Chương 22\. Những ngày ở quê/);
        assert.doesNotMatch(chu, /Chương 21/); // trang bên cạnh
        assert.match(chu, /Họ mang theo sách/);
        const la = chu.split(/\s+/).filter((t) => t && !/[\p{L}\p{N}]/u.test(t));
        assert.ok(la.length <= 2, `ký hiệu rác: ${la.join(' ')}`);
      },
    ],
    [
      'bong-trai.jpg', // bóng điện thoại đổ lên lề trái: chữ đầu dòng phải còn đủ
      (f) => {
        const { chu } = chuWord(f);
        for (const d of ['Chương 35', 'Nhiệm vụ của học sinh', 'Trong thư viện nhỏ', 'Người quản lý kiểm tra', 'thuốc men và rất nhiều']) assert.ok(chu.includes(d), `mất chữ: ${d}`);
      },
    ],
    ['anh-chup.jpg', (f) => assert.match(chuWord(f).chu, /hoàn thành quyết toán, bàn giao công việc/)],
  ].map(async ([ten, soat]) => {
    const p = await (await b.newContext()).newPage();
    await p.goto('http://localhost:5299/');
    await p.waitForFunction(() => window.CC);
    const t0 = Date.now();
    const cho = p.waitForEvent('download', { timeout: 90_000 });
    await p.setInputFiles('#tep', mau(ten));
    const d = await cho.catch(async () => {
      throw new Error((await p.textContent('#nk')) || 'quá lâu');
    });
    const f = path.join(ra, ten + path.extname(d.suggestedFilename()));
    await d.saveAs(f);
    soat(f);
    return `${ten}: ${Date.now() - t0} ms`;
  }),
);
await b.close();
await may.close();
for (const k of kq) console.log(k.status === 'fulfilled' ? '✔ ' + k.value : '✘ ' + k.reason.stack);
process.exit(kq.some((k) => k.status === 'rejected') ? 1 : 0);
