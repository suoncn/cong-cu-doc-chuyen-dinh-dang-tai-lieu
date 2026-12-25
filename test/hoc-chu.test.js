import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apDungHoc, dsDaHoc, hocChu, lamDay, quenChu, taoKho } from '../src/hoc-chu.js';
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
