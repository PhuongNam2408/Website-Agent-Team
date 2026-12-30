# Tạo website mới

Dùng khi: người dùng muốn một website chưa có trong du-an/.

1. **Hỏi tối đa 4 câu**, chỉ hỏi thứ làm thay đổi kết quả: ai xem, họ cần làm được gì, cần lưu gì, ai xem dữ liệu. Đừng hỏi về công nghệ.
2. Viết `yeu-cau.md`: lời nhắn gốc, câu trả lời, phần làm, phần không làm, và một câu "Coi là xong khi".
   **Duyệt 1:** cho người dùng xem bản này.
3. Giao `thiet-ke` dựng bản mẫu. Gửi `cham-diem` chấm. Đạt rồi mới cho người dùng xem.
   **Duyệt 2:** người dùng xem bản mẫu trên trình duyệt.
4. Viết `giao-keo.json` **trước khi** gọi frontend và backend. Mỗi ô có tên, nhãn, ví dụ đúng và ví dụ sai.
5. Giao `frontend` và `backend` song song, rồi `kiem-thu`, rồi `cham-diem`.
6. FAIL thì chỉ gửi các dòng FAIL cho đúng agent cần sửa. Tối đa 3 vòng, vẫn hỏng thì dừng và báo người dùng.
7. Giao `ha-tang` đưa lên bản thử.
   **Duyệt 3:** người dùng tự dùng bản thử, đồng ý rồi mới lên bản chính thức.

Bỏ qua `backend` nếu website không lưu gì.
