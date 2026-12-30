# Form đăng ký

Dùng khi: trang có form gửi dữ liệu về máy chủ.

1. Lấy thuộc tính `name` của từng ô từ `giao-keo.json`, chép nguyên văn. Không tự đặt tên, không đổi sang kiểu chữ khác.
2. Mỗi ô có `<label for>`. Chữ trong ô từ 16 px, nếu không iPhone sẽ tự phóng to trang.
3. Câu báo lỗi nằm ngay dưới ô sai, lấy từ `loi.<tên ô>` mà máy chủ trả về. Đưa con trỏ về ô sai đầu tiên.
4. Gửi xong thì ẩn form, hiện phần tử có `data-ket-qua="thanh-cong"` nhắc lại thông tin vừa gửi.
5. Mất mạng: giữ nguyên những gì đã nhập và nói cách làm tiếp.
6. Tự mở ở 360 px trước khi nộp.
