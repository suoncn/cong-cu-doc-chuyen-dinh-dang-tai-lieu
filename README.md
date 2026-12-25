# Công cụ đọc chuyển định dạng tài liệu

Bộ mã đọc và chuyển đổi giấy tờ, viết cho văn bản tiếng Việt. Web **Phẳng** dùng công cụ này. Mọi việc chạy ngay trong trình duyệt của người dùng: không cần máy chủ, không gửi giấy tờ đi đâu.

| Việc | Hàm | Cách làm |
|---|---|---|
| Word (.doc, .docx) → PDF | `wordSangPdf` | LibreOffice bản WebAssembly |
| PDF → Word | `pdfSangWord` | đọc chữ và đường kẻ bằng pdf.js, tự dựng lại đoạn văn, bảng, quốc hiệu, chữ ký, số trang |
| Ảnh → PDF | `anhSangPdf` | ghi thẳng ảnh vào trang A4 |
| Ảnh hoặc PDF scan → Word | `docAnh`, `chuSangWord` | Tesseract đọc hai lượt bằng hai bộ dữ liệu rồi đối chiếu, đọc lại chỗ ngờ, cắt hình ghép vào Word, đánh dấu từ nên soát lại |
| Scan bằng camera | `timMepTuNguon`, `timTrang`, `xuLyTrang` | tìm mép giấy, bỏ trang sách bên cạnh, làm phẳng trang cong, xoá ngón tay và vật che ở mép, khử bóng, làm rõ chữ |
| Tự học chữ đã sửa | `hocChu`, `apDungHoc` | nhớ chữ người dùng xác nhận kèm chữ đứng trước, đứng sau; đủ lần thì tự sửa hoặc thôi hỏi |
| Dọn ảnh có sẵn | `donAnh` | như trên, nhưng ảnh đã sạch thì để nguyên |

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
| Tự học quá vội hoặc quá chậm | `LAN_NGU_CANH`, `LAN_CHUNG` trong `src/hoc-chu.js` |
| Học chung: thứ gì được góp, bao nhiêu người thì tin | `chonGop`, `mauHopLe`, `gopKho` trong `src/hoc-chu.js` |
| Mép trang cắt vào chữ | `src/noi-mep.js` |
| Tô vàng quá nhiều hoặc quá ít | ngưỡng `nguong` trong `src/soat-dau.js` |
| Đọc sót chữ | `src/doc-chu.js` |
| Chọn sai giữa hai lượt đọc | `src/doi-chieu.js`, chỗ ngờ đọc lại: `src/doc-lai.js` |
| Sót hình vẽ, nhận nhầm chữ thành hình | `src/tim-hinh.js` |
| Hình vẽ, tranh ảnh, vết bẩn bị đọc thành chữ | `src/loc-chu.js` |
| PDF sang Word bị dính đoạn, tách đoạn, lệch bảng | `src/dung-trang.js` |
| Sai phông, cỡ chữ, lề trong file Word | `src/xuat-word.js` |
| Không nhận ra mép giấy | `src/nhan-mep.js` |
| Dính trang sách bên cạnh | `src/gay-sach.js`, `src/nghieng.js` (ngưỡng `CO_GAY` trong `src/nhan-mep.js`) |
| Trang cong chưa phẳng, hoặc bị nắn méo | `src/lam-phang.js` |
| Còn sót ngón tay, xoá nhầm nội dung, chữ mờ, nền bẩn | `src/lam-sach.js` |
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

Web `phang` trỏ vào đúng một commit của kho này, nên sửa ở đây chưa làm web thay đổi ngay.

1. Sửa xong, chạy `npm test`, tăng `version` trong `package.json` rồi đẩy lên nhánh `main`.
2. Mở danh sách commit trên GitHub, chép mã đầy đủ (40 ký tự) của commit mới nhất.
3. Trong kho web `phang`, chạy lệnh dưới đây rồi đẩy lên cả `package.json` và `package-lock.json`. Cloudflare tự dựng lại trang.

```bash
npm install https://codeload.github.com/suoncn/cong-cu-doc-chuyen-dinh-dang-tai-lieu/tar.gz/<mã commit>
```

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
