// Luồng riêng cho việc nặng về ảnh, để camera và nút bấm không bị khựng.
import { viecAnh } from './viec-anh.js';

self.onmessage = ({ data: { ma, viec, thamSo } }) => {
  try {
    const kq = viecAnh[viec](...thamSo);
    self.postMessage({ ma, kq }, kq?.data ? [kq.data.buffer] : []);
  } catch (e) {
    self.postMessage({ ma, loi: String(e?.stack || e) });
  }
};
