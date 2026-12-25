# Công cụ đọc chuyển định dạng tài liệu

Bộ mã đọc và chuyển đổi giấy tờ, viết cho văn bản tiếng Việt. Web **Phẳng** dùng công cụ này. Mọi việc chạy ngay trong trình duyệt của người dùng: không cần máy chủ, không gửi giấy tờ đi đâu.

| Việc | Hàm | Cách làm |
|---|---|---|
| Word (.doc, .docx) → PDF | `wordSangPdf` | LibreOffice bản WebAssembly |
| PDF → Word | `pdfSangWord` | đọc chữ và đường kẻ bằng pdf.js, tự dựng lại đoạn văn, bảng, quốc hiệu, chữ ký, số trang |
| Ảnh → PDF | `anhSangPdf` | ghi thẳng ảnh vào trang A4 |
| Ảnh hoặc PDF scan → Word | `docAnh`, `chuSangWord` | Tesseract đọc chữ, đánh dấu từ nên soát lại |
| Scan bằng camera | `timMepTuNguon`, `nanPhang`, `lamRo` | tìm mép giấy, nắn phẳng, làm rõ chữ |

## Chạy thử trên máy

Cần Node 20 trở lên.

```bash
npm install
```

```bash
npm run dev
```

Mở http://localhost:5199, chọn file, kết quả tải về ngay.

## Sửa ở đâu khi thấy lỗi

| Hiện tượng | Tệp cần xem |
|---|---|
| Máy đọc sai dấu một từ mà không tô vàng | thêm cụm từ đúng vào `du-lieu/tu-bo-sung.txt`, mỗi dòng một cụm |
| Tô vàng quá nhiều hoặc quá ít | ngưỡng `nguong` trong `src/soat-dau.js` |
| Đọc sót chữ, lẫn vết bẩn thành chữ | `src/doc-chu.js` |
| PDF sang Word bị dính đoạn, tách đoạn, lệch bảng | `src/dung-trang.js` |
| Sai phông, cỡ chữ, lề trong file Word | `src/xuat-word.js` |
| Không nhận ra mép giấy | `src/nhan-mep.js` |
| Word sang PDF thiếu phông | `GIU_PHONG` trong `scripts/chuan-bi-tai-nguyen.mjs` |

Sửa xong, chạy kiểm tra:

```bash
npm test
```

```bash
npx playwright install chromium
```

```bash
npm run test:trinh-duyet
```

Lệnh giữa chỉ cần chạy một lần.

## Ra bản mới để web dùng

1. Tăng `version` trong `package.json`, đẩy lên GitHub.
2. Tạo tag mới, ví dụ `v1.0.1`.
3. Trong kho web `phang`, sửa số bản ở dòng `cong-cu-doc-chuyen-dinh-dang-tai-lieu` của `package.json`, chạy `npm install`, rồi đẩy lên. Cloudflare tự dựng lại trang.

## Dùng trong web khác

```js
import { datGoc, wordSangPdf } from 'cong-cu-doc-chuyen-dinh-dang-tai-lieu';

datGoc('/cong-cu/'); // nơi đặt tài nguyên
const pdf = await wordSangPdf(tep, { tienDo: ({ buoc, phan }) => console.log(buoc, phan) });
```

Trước khi dựng web, chạy `chuan-bi-tai-nguyen public/cong-cu` để chép tài nguyên (khoảng 70 MB, mỗi tệp dưới 25 MB).

Word → PDF cần hai header trên mọi trang:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## Giới hạn đã biết

- Word → PDF tải khoảng 58 MB ở lần đầu, các lần sau dùng bản đã lưu trong máy. Cần khoảng 1 GB bộ nhớ, nên điện thoại có thể không chạy được.
- Phông không có sẵn được thay bằng phông gần giống nhất.
- Không đọc được chữ viết tay. Chữ đọc từ ảnh không giữ in đậm, in nghiêng (trừ dòng viết hoa toàn bộ).
- PDF dùng phông cũ (VNI, .VnTime) được đọc lại từ hình như bản scan.
- PDF → Word bỏ qua chữ xoay nghiêng, công thức và hình vẽ; ảnh thì giữ.

## Giấy phép

Mã của công cụ: MIT. Thư viện và dữ liệu đi kèm: xem `GIAY-PHEP-BEN-THU-BA.md`.
