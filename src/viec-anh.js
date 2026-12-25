import { noiMep } from './noi-mep.js';
import { timMep } from './nhan-mep.js';
import { xuLyMang } from './xu-ly-trang.js';

/** Các việc chạy được ở cả luồng riêng lẫn luồng chính. */
export const viecAnh = { timMep, noiMep, xuLyMang };
