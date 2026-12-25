#!/usr/bin/env node
// Chuẩn bị các tệp nặng (LibreOffice, bộ đọc chữ, từ điển) để đặt lên máy chủ tĩnh.
// Dùng: node chuan-bi-tai-nguyen.mjs <thư mục đích, ví dụ public/cong-cu>
//
// Việc chính:
//  - bỏ phông chữ và giao diện LibreOffice không dùng tới, nén lại
//  - cắt tệp lớn thành khúc dưới 20 MB vì Cloudflare chỉ nhận tối đa 25 MB mỗi tệp
//  - gắn mã băm vào tên tệp, ghi danh sách vào danh-sach.json
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const day = path.dirname(fileURLToPath(import.meta.url));
const dich = path.resolve(process.argv[2] || 'public/cong-cu');
const KHUC = 20 * 1024 * 1024;
const can = createRequire(import.meta.url);

const timGoi = (ten) => {
  for (const goc of can.resolve.paths(ten)) {
    const p = path.join(goc, ten);
    if (fs.existsSync(path.join(p, 'package.json'))) return p;
  }
  throw new Error(`Chưa cài gói ${ten}. Chạy npm install trước.`);
};
const phienBan = (goi) => JSON.parse(fs.readFileSync(path.join(goi, 'package.json'), 'utf8')).version;

const lo = path.join(timGoi('@bentopdf/libreoffice-wasm'), 'assets');
const tessCore = timGoi('tesseract.js-core');
const tess = timGoi('tesseract.js');
const pdf = timGoi('pdfjs-dist');
const vie = timGoi('@tesseract.js-data/vie');
const tuDien = path.join(day, '..', 'du-lieu');

// Nếu không có gì đổi thì khỏi làm lại.
const dau = createHash('sha256');
for (const f of [fileURLToPath(import.meta.url), path.join(tuDien, 'tu-ghep.txt'), path.join(tuDien, 'tu-bo-sung.txt'), path.join(tuDien, 'chu-viet-2.traineddata.gz')]) dau.update(fs.readFileSync(f));
for (const g of [path.dirname(lo), tessCore, tess, vie, pdf]) dau.update(g.split('node_modules').pop() + phienBan(g));
const dauVet = dau.digest('hex').slice(0, 16);
const tepDanhSach = path.join(dich, 'danh-sach.json');
if (fs.existsSync(tepDanhSach) && JSON.parse(fs.readFileSync(tepDanhSach, 'utf8')).dauVet === dauVet) {
  console.log('Tài nguyên đã sẵn sàng, không cần làm lại.');
  process.exit(0);
}
fs.rmSync(dich, { recursive: true, force: true });
fs.mkdirSync(dich, { recursive: true });

const danhSach = { dauVet, tep: {} };
const bam = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);

/** Tệp nén, cắt khúc; trình duyệt tự ghép và giải nén. */
function ghiNen(ten, noiDung) {
  const nen = gzipSync(noiDung, { level: 9 });
  const ma = bam(nen);
  const khuc = [];
  for (let i = 0, n = 0; i < nen.length; i += KHUC, n++) {
    const t = `${ten}.${ma}.${n}.bin`;
    fs.writeFileSync(path.join(dich, t), nen.subarray(i, i + KHUC));
    khuc.push(t);
  }
  danhSach.tep[ten] = { khuc, nen: true, byte: nen.length };
}
/** Tệp để nguyên (mã JS nạp thẳng bằng đường dẫn). */
function ghiThang(ten, noiDung) {
  const b = Buffer.from(noiDung);
  const { name, ext } = path.parse(ten);
  const t = `${name}.${bam(b)}${ext}`;
  fs.writeFileSync(path.join(dich, t), b);
  danhSach.tep[ten] = { duong: t, byte: b.length };
}
function thay(s, cu, moi, moTa) {
  if (!s.includes(cu)) throw new Error(`Bản LibreOffice đã đổi, không vá được: ${moTa}`);
  return s.replaceAll(cu, moi);
}

// ---------- LibreOffice ----------
let soffice = fs.readFileSync(path.join(lo, 'soffice.js'), 'utf8');
const data = gunzipSync(fs.readFileSync(path.join(lo, 'soffice.data.gz')));
const dauGoi = soffice.indexOf('loadPackage({files:[');
const cuoiGoi = soffice.indexOf(']', dauGoi);
const muc = [...soffice.slice(dauGoi, cuoiGoi).matchAll(/\{filename:"([^"]+)",start:(\d+),end:(\d+)([^}]*)\}/g)];
if (muc.length < 1000) throw new Error('Bản LibreOffice đã đổi, không đọc được danh sách tệp.');

// Phông giữ lại: đủ thay cho Times New Roman, Arial, Courier New, Calibri, Cambria và ký hiệu.
const GIU_PHONG = /\/(Liberation(Serif|Sans|Mono)-|Carlito-|Caladea-|opens___|DejaVuSans(-Bold)?\.ttf|DejaVuSerif(-Bold)?\.ttf|NotoSans-|NotoSerif-)/;
const giu = (f) => {
  if (/\/fonts\/truetype\//.test(f)) return GIU_PHONG.test(f);
  if (/\/notebookbar[^/]*\.ui$/.test(f)) return false;
  if (/\/images_[a-z_]+\.zip$/.test(f)) return false;
  if (/^\/android\//.test(f)) return false;
  return true;
};
const manh = [];
const mucMoi = [];
let viTri = 0;
for (const [, ten, a, b, them] of muc) {
  if (!giu(ten)) continue;
  const m = data.subarray(+a, +b);
  mucMoi.push(`{filename:${JSON.stringify(ten)},start:${viTri},end:${viTri + m.length}${them}}`);
  manh.push(m);
  viTri += m.length;
}
soffice = soffice.slice(0, dauGoi) + 'loadPackage({files:[' + mucMoi.join(',') + soffice.slice(cuoiGoi);
soffice = soffice.replace(/remote_package_size:\d+/, `remote_package_size:${viTri}`);
if (!soffice.includes(`remote_package_size:${viTri}`)) throw new Error('Không vá được kích thước gói LibreOffice.');
// Giới hạn bộ nhớ tối đa 2 GB thay vì 4 GB, để máy yếu còn cấp phát được.
soffice = thay(soffice, 'maximum:65536,shared:true', 'maximum:32768,shared:true', 'giới hạn bộ nhớ');
// Bản gốc chỉ mở sẵn 4 luồng. LibreOffice cần luồng thứ năm lúc luồng chính đang bận thì
// không ai mở được nữa và treo hẳn (đo được 3/18 lần khi máy bận). Mở sẵn 12 luồng.
soffice = thay(soffice, 'var pthreadPoolSize=4;', 'var pthreadPoolSize=12;', 'số luồng mở sẵn');

let dieuKhien = fs.readFileSync(path.join(lo, 'browser.worker.global.js'), 'utf8');
dieuKhien = thay(dieuKhien, '"+ALL"', '"-INFO-WARN"', 'tắt nhật ký');
dieuKhien = 'console.log=console.info=console.warn=console.error=()=>{};\n' + dieuKhien.replace(/\/\/# sourceMappingURL=.*/g, '');

ghiNen('soffice.wasm', gunzipSync(fs.readFileSync(path.join(lo, 'soffice.wasm.gz'))));
ghiNen('soffice.data', Buffer.concat(manh));
ghiThang('soffice.js', soffice);
ghiThang('soffice.worker.js', fs.readFileSync(path.join(lo, 'soffice.worker.js')));
ghiThang('soffice.dieu-khien.js', dieuKhien);

// ---------- Bộ đọc chữ ----------
const vieDir = fs.readdirSync(vie).includes('4.0.0_best_int') ? '4.0.0_best_int' : '4.0.0';
fs.mkdirSync(path.join(dich, 'doc-chu'));
fs.copyFileSync(path.join(vie, vieDir, 'vie.traineddata.gz'), path.join(dich, 'doc-chu', 'vie.traineddata.gz'));
// Bộ thứ hai: script/Vietnamese của tessdata_best, đã đổi sang số nguyên (combine_tessdata -c) cho nhẹ.
fs.copyFileSync(path.join(tuDien, 'chu-viet-2.traineddata.gz'), path.join(dich, 'doc-chu', 'viet2.traineddata.gz'));
fs.copyFileSync(path.join(tess, 'dist', 'worker.min.js'), path.join(dich, 'doc-chu', 'worker.min.js'));
for (const f of fs.readdirSync(tessCore)) if (/-lstm\.wasm\.js$/.test(f)) fs.copyFileSync(path.join(tessCore, f), path.join(dich, 'doc-chu', f));

// ---------- Đọc PDF ----------
ghiThang('pdf.worker.mjs', fs.readFileSync(path.join(pdf, 'legacy/build/pdf.worker.min.mjs')));
for (const [tu, den] of [['standard_fonts', 'phong'], ['cmaps', 'cmap'], ['wasm', 'wasm']]) fs.cpSync(path.join(pdf, tu), path.join(dich, 'pdf', den), { recursive: true });

// ---------- Từ điển soát dấu ----------
// Lưu các cặp âm tiết đứng cạnh nhau trong từ ghép, và danh sách âm tiết có thật.
const am = new Map();
const cap = new Set();
const docTu = (f) => fs.readFileSync(path.join(tuDien, f), 'utf8').split(/\r?\n/).filter((d) => d && !d.startsWith('#'));
for (const dong of [...docTu('tu-ghep.txt'), ...docTu('tu-bo-sung.txt')]) {
  const t = dong.normalize('NFC').toLowerCase().split(/[\s-]+/).filter((x) => /^\p{L}+$/u.test(x));
  t.forEach((x) => am.set(x, (am.get(x) || 0) + 1));
  for (let i = 1; i < t.length; i++) cap.add(t[i - 1] + ' ' + t[i]);
}
ghiNen('tu-dien', Buffer.from(JSON.stringify({ am: [...am].map(([k, v]) => k + ':' + v).join(' '), cap: [...cap].join('|') })));

fs.writeFileSync(tepDanhSach, JSON.stringify(danhSach));
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
for (const [k, v] of Object.entries(danhSach.tep)) console.log(k.padEnd(24), mb(v.byte), v.khuc ? `${v.khuc.length} khúc` : '');
