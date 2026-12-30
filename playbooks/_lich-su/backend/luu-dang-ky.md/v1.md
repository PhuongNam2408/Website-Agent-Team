# Lưu dữ liệu từ form

Dùng khi: cần nhận dữ liệu từ form, kiểm tra, lưu lại và cho chủ trang xem.

1. Tên ô, đường dẫn, mã trả về: theo `giao-keo.json`.
2. Kiểm tra lại mọi ô ở máy chủ, kể cả khi trang đã kiểm tra. Số điện thoại Việt Nam: bỏ dấu cách, rồi đủ 10 số bắt đầu bằng 0.
3. Sai thì trả 422 kèm câu tiếng Việt nói rõ cách sửa cho từng ô.
4. Dữ liệu nằm ngoài thư mục mã nguồn, ở đường dẫn lấy từ biến môi trường, để triển khai lại không mất.
5. Trang quản trị: thiếu mật khẩu trong biến môi trường thì khoá hẳn, không mở tạm.
6. File CSV cho Excel: thêm BOM ở đầu để không vỡ dấu, và chặn ô bắt đầu bằng `=`, `+`, `-`, `@`.
7. Có `GET /suc-khoe` để Coolify biết website còn sống.
