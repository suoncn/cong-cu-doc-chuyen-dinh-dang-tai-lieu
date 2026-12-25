# Phần mềm và dữ liệu của bên thứ ba

Mã trong `src/` và `scripts/` dùng giấy phép MIT (xem `LICENSE`). Các phần dưới đây giữ giấy phép riêng.

| Thành phần | Dùng để | Giấy phép | Nguồn |
|---|---|---|---|
| LibreOffice, bản WebAssembly `@bentopdf/libreoffice-wasm` | Word sang PDF | MPL-2.0 | https://www.npmjs.com/package/@bentopdf/libreoffice-wasm, https://www.libreoffice.org |
| Phông Liberation, Carlito, Caladea, DejaVu, Noto, Open Sans (kèm trong LibreOffice) | hiện chữ khi tạo PDF | OFL, Apache-2.0, Bitstream Vera | trong gói LibreOffice |
| pdf.js (`pdfjs-dist`) | đọc PDF | Apache-2.0 | https://github.com/mozilla/pdf.js |
| Tesseract.js và Tesseract | đọc chữ trong ảnh | Apache-2.0 | https://github.com/naptha/tesseract.js |
| Dữ liệu tiếng Việt `@tesseract.js-data/vie` (tessdata_best) | đọc chữ tiếng Việt | Apache-2.0 | https://github.com/tesseract-ocr/tessdata_best |
| `du-lieu/chu-viet-2.traineddata.gz` (tessdata_best, script/Vietnamese, đã đổi sang số nguyên) | đọc chữ tiếng Việt, lượt đối chiếu | Apache-2.0 | https://github.com/tesseract-ocr/tessdata_best |
| docx | ghi tệp Word | MIT | https://github.com/dolanmiu/docx |
| `du-lieu/tu-ghep.txt` (Viet74K, Hồ Ngọc Đức) | soát dấu tiếng Việt | GPL-2.0 | https://github.com/duyet/vietnamese-wordlist |

`scripts/chuan-bi-tai-nguyen.mjs` có sửa bản LibreOffice khi chuẩn bị tài nguyên: bỏ phông và biểu tượng không dùng, hạ trần bộ nhớ, mở sẵn nhiều luồng hơn và tắt nhật ký. Mọi chỗ sửa đều nằm trong tệp đó.

Danh sách từ `tu-ghep.txt` là dữ liệu đứng riêng. Ai cần tránh GPL thì thay bằng danh sách khác cùng dạng (mỗi dòng một cụm từ), không phải sửa mã.

`test/mau/sach-mo.jpg` là trang sách dựng bằng máy, có dùng ảnh con mèo Chelsea (CC0, Stéfan van der Walt) lấy từ scikit-image.
