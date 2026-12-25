import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ghiPdf } from '../src/anh-sang-pdf.js';
import { chonChu } from '../src/doi-chieu.js';
import { dungTrang, tachDauChan } from '../src/dung-trang.js';
import { nghiengChu } from '../src/nghieng.js';
import { dungTuDien, suaKieuCu } from '../src/soat-dau.js';
import { timHinh } from '../src/tim-hinh.js';

const c = (t, x0, y, x1 = x0 + t.length * 5.8) => ({ t, x0, x1, y, co: 13 });
const chuDoan = (d) => d.chu.map((x) => x.t).join('');
const le = { trai: 50, phai: 500 };

test('chữ chạy quanh hình nối thành một đoạn, chú thích đi theo hình', () => {
  const chu = [
    c('Dòng một chạy hết bề ngang của trang sách này nhé bạn ơi', 50, 100, 500),
    c('dòng hai thụt vào vì có hình ở bên trái rồi', 180, 118, 500),
    c('dòng ba cũng thụt vào y như vậy đó bạn', 180, 136, 500),
    c('h. 145', 90, 172),
    c('dòng bốn vẫn còn nằm bên cạnh cái hình', 180, 154, 500),
    c('dòng năm vẫn vậy cho tới hết phần chú', 180, 172, 500),
    c('dòng sáu trở ra hết lề và kết thúc.', 50, 190),
  ];
  const { khoi } = dungTrang({ rong: 595, cao: 842, chu, ngang: [], doc: [], hinh: [{ x0: 70, y0: 108, x1: 150, y1: 158, kieu: 'png', byte: new Uint8Array() }] }, le);
  assert.deepEqual(khoi.map((k) => k.loai), ['hinh', 'doan']);
  const [h, d] = khoi;
  assert.equal(h.quanh, 'trai');
  assert.equal(h.chuThich.map(chuDoan).join(), 'h. 145');
  assert.match(chuDoan(d), /^Dòng một .* dòng hai .* dòng sáu trở ra hết lề và kết thúc\.$/);
  assert.equal(d.thutTrai, 0);
});

test('hình đứng riêng giữa trang thành một khối, chú thích ở dưới', () => {
  const chu = [c('Đoạn trên.', 50, 100), c('Hình 2. Con mèo', 230, 330), c('Đoạn dưới.', 50, 370)];
  const { khoi } = dungTrang({ rong: 595, cao: 842, chu, ngang: [], doc: [], hinh: [{ x0: 125, y0: 120, x1: 425, y1: 315, kieu: 'jpg', byte: new Uint8Array() }] }, le);
  assert.deepEqual(khoi.map((k) => k.loai), ['doan', 'hinh', 'doan']);
  assert.equal(khoi[1].can, 'giua');
  assert.equal(khoi[1].quanh, null);
  assert.equal(khoi[1].chuThich.length, 1);
});

test('số trang giữ đúng số in trong sách', () => {
  const ts = [189, 190].map((n) => ({ rong: 595, cao: 842, ngang: [], doc: [], chu: [c('Nội dung', 50, 100), c(String(n), 480, 800)] }));
  const r = tachDauChan(ts);
  assert.equal(r.batDau, 189);
  assert.equal(r.chan[0].t, '{trang}');
  const le2 = [189, 175].map((n) => ({ rong: 595, cao: 842, ngang: [], doc: [], chu: [c('Nội dung', 50, 100), c(String(n), 480, 800)] }));
  assert.equal(tachDauChan(le2).chan, null);
  assert.deepEqual(le2.map((t) => t.chu.at(-1).t), ['189', '175']);
});

test('nhận ra hình vẽ nét, không nhầm chữ và gạch chân', () => {
  const [W, H] = [1200, 1600];
  const ve = (hinh) => {
    const d = new Uint8ClampedArray(W * H * 4).fill(255);
    const to = (x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) d.fill(20, (y * W + x0) * 4, (y * W + x0 + w) * 4);
    };
    for (let y = 100; y < 1500; y += 44) for (let x = 100; x < 1100; x += 22) if (!(hinh && x < 420 && y > 400 && y < 900) && x % 154 > 22) to(x, y, 13, 18);
    to(200, 166, 300, 4);
    if (hinh) {
      to(180, 460, 5, 330);
      to(300, 460, 5, 330);
      to(150, 790, 190, 30);
    }
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    return d;
  };
  assert.deepEqual(timHinh(ve(false), W, H), []);
  const [h, ...khac] = timHinh(ve(true), W, H);
  assert.equal(khac.length, 0);
  assert.ok(h.x0 > 120 && h.x0 < 152 && h.x1 > 338 && h.x1 < 370 && h.y0 < 462 && h.y1 > 818);
});

const td = dungTuDien({ am: 'đặc:9 điềm:2 điểm:9 bình:9 ồn:9 ổn:9 tồng:1 tổng:9 quát:9 phú:9 phứ:1 cách:9 kẻ:9 có:9 là:9', cap: 'đặc điểm|bình ổn|tổng quát' });
const tu = (s, tin = 90) => s.split(' ').map((t) => ({ t, tin, nghi: false, goiY: [] }));

test('sách in kiểu cũ: dấu hỏi trông như dấu huyền', () => {
  const ds = tu('đặc điềm bình ồn');
  assert.equal(suaKieuCu(ds, td), 2);
  assert.equal(ds.map((w) => w.t).join(' '), 'đặc điểm bình ổn');
  const mot = tu('là bình ồn');
  assert.equal(suaKieuCu(mot, td), 0); // chỉ một chỗ thì chưa đủ căn cứ
});

test('đối chiếu các lượt đọc: chọn chữ hợp với chữ bên cạnh và với cả trang', () => {
  const a = tu('tồng quát', 70);
  a[0].phu = { t: 'tổng', tin: 66 };
  chonChu(a, td);
  assert.equal(a[0].t, 'tổng');
  const b = [...tu('kẻ phú cách', 95), ...tu('là phứ cách', 60)];
  chonChu(b, td);
  assert.equal(b.map((w) => w.t).join(' '), 'kẻ phú cách là phú cách');
});

test('PDF có lớp chữ ẩn', () => {
  const p = new TextDecoder('latin1').decode(ghiPdf([{ rong: 10, cao: 14, kenh: 3, byte: new Uint8Array(4), chu: { rong: 100, cao: 140, tu: [{ t: 'Mũi', x0: 10, x1: 30, y: 20, co: 12 }] } }]));
  assert.match(p, /3 Tr/);
  assert.match(p, /<0169>/); // ũ
  assert.doesNotMatch(new TextDecoder('latin1').decode(ghiPdf([{ rong: 10, cao: 14, kenh: 3, byte: new Uint8Array(4) }])), /Font/);
});

test('đo độ nghiêng của dòng chữ', () => {
  const [W, H] = [240, 320];
  for (const g of [-14, 0, 9]) {
    const a = new Uint8Array(W * H).fill(220);
    const k = Math.tan((g * Math.PI) / 180);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((y - x * k) % 9 + 9) % 9 < 3 && x % 5 < 4) a[y * W + x] = 90;
    assert.ok(Math.abs(nghiengChu(a, W, H).do - g) < 1.6);
  }
});
