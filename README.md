# Lương Net

Công cụ tính lương gross – net và thuế thưởng Tết cho người lao động tại Việt Nam.
Trang: https://hiennguyen-tth.github.io/luong-net/

- Gross ra net, net ra gross (đúng tới từng đồng), theo vùng, người phụ thuộc, mức đóng bảo hiểm.
- Thưởng trả cùng tháng lương: thuế tăng thêm, tiền còn lại, ước tính khi quyết toán cả năm.
- Chạy hoàn toàn trên máy người dùng. Không lưu, không gửi số liệu, không gọi ra ngoài.

Số liệu pháp lý cập nhật 28/12/2026, nằm ở đầu tệp `js/tax.js`. Kết quả là ước tính, không phải tư vấn thuế.

## Kiểm thử

    node --test tests/tax.test.js
    python3 tests/ui_test.py

`ui_test.py` cần Playwright và Google Chrome. Ảnh chụp lưu vào thư mục đặt trong biến `SHOTS`.

## Giấy phép

Mã nguồn: MIT. Phông IBM Plex Sans và Bitter: SIL OFL 1.1, xem `fonts/`.
