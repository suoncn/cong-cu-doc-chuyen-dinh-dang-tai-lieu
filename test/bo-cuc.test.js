import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dungTrang, tachDauChan, timBang } from '../src/dung-trang.js';

const c = (t, x0, y, co = 13, them = {}) => ({ t, x0, x1: x0 + t.length * co * 0.45, y, co, ...them });
const trang = (chu, ngang = [], doc = []) => ({ rong: 595, cao: 842, chu, ngang, doc });
const le = { trai: 85, phai: 538 };
const chuDoan = (d) => d.chu.map((x) => x.t).join('');

test('nối các dòng của một đoạn, tách khi có số thứ tự', () => {
  const dai = 'Căn cứ Bộ luật Lao động và tình hình sản xuất kinh doanh của công ty năm nay x';
  const { khoi } = dungTrang(trang([c(dai, 85, 100), c('quy định của pháp luật.', 85, 117), c('1. Phân công trực', 85, 134), c('2. Kiểm kê', 85, 151)]), le);
  assert.deepEqual(khoi.map(chuDoan), [dai + ' quy định của pháp luật.', '1. Phân công trực', '2. Kiểm kê']);
});

test('quốc hiệu và tên cơ quan nằm cạnh nhau thành bảng hai cột không viền', () => {
  const giua = (t, x, y) => c(t, x - (t.length * 13 * 0.45) / 2, y);
  const { khoi } = dungTrang(trang([giua('CÔNG TY ÁNH DƯƠNG', 180, 60), giua('CỘNG HÒA XÃ HỘI CHỦ NGHĨA', 420, 60), giua('Số: 12', 180, 76), giua('Độc lập - Tự do', 420, 76)]), le);
  assert.equal(khoi.length, 1);
  assert.equal(khoi[0].vien, false);
  assert.deepEqual(khoi[0].hang[0].o.map((o) => o.doan.map(chuDoan)), [['CÔNG TY ÁNH DƯƠNG', 'Số: 12'], ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA', 'Độc lập - Tự do']]);
  assert.ok(khoi[0].hang[0].o.every((o) => o.doan.every((d) => d.can === 'giua')));
});

test('bảng có kẻ, ô gộp ngang', () => {
  const ngang = [100, 120, 140].map((y) => ({ x0: 85, x1: 385, y }));
  const doc = [{ x: 85, y0: 100, y1: 140 }, { x: 185, y0: 120, y1: 140 }, { x: 285, y0: 100, y1: 140 }, { x: 385, y0: 100, y1: 140 }];
  const [b] = timBang(trang([], ngang, doc));
  assert.equal(b.o.length, 5);
  assert.equal(b.o[0].gopCot, 2);
});

test('số trang thành chân trang', () => {
  const ts = [1, 2, 3].map((n) => trang([c('Nội dung', 85, 100), c(String(n), 295, 810)]));
  const { chan } = tachDauChan(ts);
  assert.equal(chan[0].t, '{trang}');
  assert.equal(chan[0].can, 'giua');
  assert.ok(ts.every((t) => t.chu.length === 1));
});

test('chữ chỉ có ở một trang thì không bị coi là chân trang', () => {
  const ts = [trang([c('Ghi chú riêng cuối trang', 85, 810)]), trang([c('abc', 85, 100)])];
  assert.equal(tachDauChan(ts).chan, null);
  assert.equal(ts[0].chu.length, 1);
});
