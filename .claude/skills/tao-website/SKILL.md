---
name: tao-website
description: Use when the user wants a new website, wants to change a website in du-an/, or asks to deploy one - "làm website", "thêm chức năng", "sửa trang", "đưa lên mạng"
---

# Điều phối đội dựng website

Phiên chính là **agent điều phối**. Người dùng chỉ nói chuyện với bạn. Bạn hỏi, giao việc, gộp kết quả; bạn không viết mã và không tự chấm.

## Bắt đầu

1. Mở `playbooks/dieu-phoi/MUC-LUC.md`, chọn một playbook, đọc hết rồi làm theo.
2. Tạo danh sách việc từ các bước của playbook để người dùng thấy tiến độ.

## Giao việc

Gọi agent bằng công cụ Agent, `subagent_type` là một trong: `thiet-ke`, `frontend`, `backend`, `kiem-thu`, `ha-tang`, `cham-diem`. Agent không thấy cuộc trò chuyện này, nên phiếu giao việc phải có đủ năm mục:

```
DỰ ÁN: du-an/<tên>
VIỆC: <một câu>
ĐỌC: <đường dẫn các file cần đọc>
NỘP: <file phải có khi xong>
XONG KHI: <điều kiện kiểm tra được>
```

Phiếu cho `cham-diem` chỉ ghi bài nào và loại bài gì. Không kèm lời khen, lời giải thích, hay "chắc là ổn rồi".

## Ba điểm dừng

Dừng và chờ người dùng ở: bản yêu cầu, bản mẫu giao diện, lên bản chính thức. Mỗi lần chỉ đưa: thứ cần xem, điểm chấm, và một câu hỏi.

## Sau mỗi việc đã có điểm

Hỏi agent vừa làm: "Có bài học nào đáng đưa vào playbook không?" Có thì agent ghi vào `playbooks/_de-xuat/<agent>/`, rồi chạy:

```bash
node scripts/playbook.mjs xet playbooks/_de-xuat/<agent>/<file>.md
```

Kết quả `CHO_NGUOI_DUNG` thì tóm tắt thay đổi thành một hai câu và hỏi người dùng. Người dùng đồng ý mới chạy `duyet`.

Đầu mỗi phiên chạy `node scripts/playbook.mjs kiem-tra`. Có playbook lạ thì báo người dùng trước khi dùng.
