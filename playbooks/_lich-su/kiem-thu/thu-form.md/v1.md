# Thử form

Dùng khi: website có form, cần viết test trước khi đem đi chấm.

Viết test cho từng dòng, chạy trên máy chủ thật ở cổng trống:

| Gửi | Phải nhận |
| --- | --- |
| Dữ liệu đúng | 201, và có trong danh sách |
| Từng ô bỏ trống | 422, báo lỗi đúng ô đó |
| `vi_du_sai` trong giao kèo | 422 |
| Số điện thoại có dấu cách | 201 |
| Tên bắt đầu bằng `=` | 201, và ô CSV có dấu nháy phía trước |
| Nội dung không phải JSON | 400, máy chủ không chết |
| Danh sách, không mật khẩu | 401 |

Thấy lỗi thì ghi cách làm lại. Không tự sửa mã.
