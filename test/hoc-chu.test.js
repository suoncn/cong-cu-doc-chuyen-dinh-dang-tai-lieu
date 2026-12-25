import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apDungHoc, chonGop, dsDaHoc, gopKho, hocChu, lamDay, mauHopLe, quenChu, taoKho } from '../src/hoc-chu.js';
import { dungTuDien, soatDau } from '../src/soat-dau.js';

const td = dungTuDien({ am: 'toàn:9 thế:9 thể:9 giới:9 cán:9 bộ:9 suốt:9 cả:9 con:9 cá:9 nhà:9 ngày:9', cap: 'thế giới|cán bộ' });
const cau = (s, nghi = []) => s.split(' ').map((t, i) => ({ t, tin: 60, nghi: nghi.includes(i), goiY: [], xuong: false }));
/** Người dùng đổi (hoặc xác nhận) chữ thứ i thành dung rồi xuất file. */
const sua = (kho, s, i, dung) => {
  const tu = cau(s);
  tu[i] = { ...tu[i], goc: tu[i].t, t: dung, daSua: true };
  return hocChu(kho, tu);
};
const doc = (kho, s, nghi) => apDungHoc(kho, cau(s, nghi), td);
const chu = (r) => r.tu.map((w) => w.t).join(' ');

test('sửa hai lần cùng ngữ cảnh thì lần sau tự sửa, ngữ cảnh khác để yên', () => {
  const kho = taoKho();
  sua(kho, 'Toàn thế cán bộ', 1, 'thể');
  const mot = doc(kho, 'Toàn thế cán bộ');
  assert.equal(chu(mot), 'Toàn thế cán bộ'); // mới một lần: chỉ gợi ý
  assert.equal(mot.tu[1].nghi, true);
  assert.equal(mot.tu[1].goiY[0], 'thể');
  sua(kho, 'toàn thế nhà', 1, 'thể');
  const hai = doc(kho, 'TOÀN THẾ cán bộ', [1]);
  assert.equal(chu(hai), 'TOÀN THỂ cán bộ');
  assert.equal(hai.tu[1].nghi, false);
  assert.equal(hai.tu[1].goc, 'THẾ');
  assert.equal(chu(doc(kho, 'cả thế giới')), 'cả thế giới');
});
test('xác nhận chữ đúng nhiều lần thì thôi tô vàng', () => {
  const kho = taoKho();
  for (const s of ['suốt cả con', 'nhà cả ngày', 'bộ cả nhà']) sua(kho, s, 1, 'cả');
  const r = doc(kho, 'ngày cả bộ', [1]);
  assert.equal(r.tu[1].nghi, false);
  assert.equal(r.so, 1);
});
test('chữ không có thật thì học xong sửa ở mọi chỗ, giữ dấu câu', () => {
  const kho = taoKho();
  for (const s of ['đi suÕt ngày', 'thức suÕt con', 'mưa suÕt bộ']) sua(kho, s, 1, 'suốt');
  assert.equal(chu(doc(kho, 'nhà suÕt, cả')), 'nhà suốt, cả');
});
test('người dùng đổi ý thì theo ý mới', () => {
  const kho = taoKho();
  for (let i = 0; i < 2; i++) sua(kho, 'toàn thế cán', 1, 'thể');
  sua(kho, 'toàn thế cán', 1, 'thế');
  assert.equal(chu(doc(kho, 'toàn thế cán')), 'toàn thế cán');
});
test('không học hai lần cùng một chỗ, không học số', () => {
  const kho = taoKho();
  const { tu, so } = sua(kho, 'toàn thế cán', 1, 'thể');
  assert.equal(so, 1);
  assert.equal(hocChu(kho, tu).so, 0);
  assert.equal(sua(kho, 'giá 125 đồng', 1, '725').so, 0);
});
test('cụm đã học làm dày từ điển, bắt được kiểu sai khác', () => {
  const kho = taoKho();
  for (let i = 0; i < 2; i++) sua(kho, 'con thế bộ', 1, 'thể');
  const tu = cau('con thề bộ').map((w) => ({ ...w, tin: 95 }));
  assert.notEqual(soatDau(structuredClone(tu), td)[1].goiY[0], 'thể');
  assert.equal(soatDau(tu, lamDay(td, kho))[1].goiY[0], 'thể');
});
test('xem và quên chữ đã học', () => {
  const kho = JSON.parse(JSON.stringify(taoKho()));
  for (let i = 0; i < 2; i++) sua(kho, 'toàn thế cán', 1, 'thể');
  assert.deepEqual(dsDaHoc(kho).map((e) => [e.ocr, e.dung, e.lan]), [['thế', 'thể', 2]]);
  quenChu(kho, 'thế');
  assert.deepEqual(kho.tu, {});
});

/** Các mẩu được góp khi người dùng đổi chữ thứ i thành dung. */
const gop = (s, i, dung) => {
  const tu = cau(s);
  tu[i] = { ...tu[i], goc: tu[i].t, t: dung, daSua: true };
  return chonGop(tu, td).map((x) => x.join('|'));
};

test('góp cho mọi người: chỉ từng chữ kèm một chữ cạnh, bỏ tên riêng và số', () => {
  assert.deepEqual(gop('vì toàn thế cán bộ', 2, 'thể').sort(), ['<toàn thế|thể', '>thế cán|thể'].sort());
  assert.deepEqual(gop('ngày cbộ nhà', 1, 'bộ').sort(), ['<ngày cbộ|bộ', '=cbộ|bộ', '>cbộ nhà|bộ'].sort());
  assert.deepEqual(gop('ông Hãng nhà', 1, 'Hằng'), []); // tên người
  assert.deepEqual(gop('Hằng cbộ 1990', 1, 'bộ'), ['=cbộ|bộ']); // chữ cạnh là tên, là số thì không kèm
  assert.deepEqual(gop('CÁN BÔ', 1, 'BỘ'), []);
  assert.deepEqual(gop('ngày 0912345678 nhà', 1, '0912345679'), []);
  assert.deepEqual(gop('gửi a.b@c nhà', 1, 'a.b@c.vn'), []);
  // cả đoạn văn cũng chỉ ra những mẩu rời, không quá hai chữ
  const tu = cau('toàn thế cán bộ suốt cả ngày').map((w) => ({ ...w, goc: w.t, daSua: true }));
  for (const [k, d] of chonGop(tu, td)) assert.ok(k.split(' ').length <= 2 && !/\s/.test(d));
  const da = tu.map((w) => ({ ...w, daHoc: true }));
  assert.deepEqual(chonGop(da, td), []);
});

test('mẩu lạ gửi lên thì không nhận', () => {
  for (const [k, d] of [['=x', 'y y'], ['=a b', 'c'], ['<a b c', 'd'], ['x', 'd'], ['=Hằng', 'hằng'], ['=x', '0912'], ['=123', 'ba'], ['=x', '<b>'], [1, 'a'], ['=' + 'a'.repeat(50), 'a']]) assert.equal(mauHopLe(k, d), false, `${k}|${d}`);
});

test('học chung: hai người là gợi ý, ba người thì tự sửa, chữ có thật chỉ gợi ý', () => {
  const doc2 = (tu, s, rieng = taoKho()) => doc(gopKho(rieng, { tu }, td), s).tu;
  assert.equal(doc2({ '=cbộ': { bộ: 1 } }, 'cán cbộ')[1].nghi, false);
  const hai = doc2({ '<cán cbộ': { bộ: 2 } }, 'cán cbộ')[1];
  assert.deepEqual([hai.t, hai.nghi, hai.goiY[0]], ['cbộ', true, 'bộ']);
  assert.equal(doc2({ '<cán cbộ': { bộ: 3 } }, 'cán cbộ')[1].t, 'bộ');
  const that = doc2({ '<toàn thế': { thể: 50 }, '=thế': { thể: 50 } }, 'toàn thế nhà thế')
  assert.deepEqual(that.map((w) => [w.t, w.nghi]), [['toàn', false], ['thế', true], ['nhà', false], ['thế', false]]);
  // mọi người không thống nhất thì bỏ qua; người này đã dạy khác thì theo người này
  assert.equal(doc2({ '<cán cbộ': { bộ: 5, bố: 4 } }, 'cán cbộ')[1].nghi, false);
  const rieng = taoKho();
  sua(rieng, 'cán cbộ', 1, 'bò');
  sua(rieng, 'cán cbộ', 1, 'bò');
  assert.equal(doc2({ '<cán cbộ': { bộ: 9 } }, 'cán cbộ', rieng)[1].t, 'bò');
  assert.equal(dsDaHoc(rieng).length, 1); // kho riêng không bị đổi
});
