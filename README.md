# Website Agent Team

Bạn mô tả website bằng tiếng Việt, một đội AI agent làm phần còn lại. Bạn chỉ nói chuyện với một agent điều phối.

> **Đây là bản demo ý tưởng.** Phần máy (bộ chấm, cổng duyệt playbook, hook phân quyền, website mẫu) chạy thật và có test. Phần agent đã viết xong hướng dẫn nhưng **chưa được chạy trong Claude Code**. Chưa nối với Coolify thật.

## Xem trong một phút

Cần Node 22 trở lên và Chrome hoặc Edge. Không phải cài thêm gói nào, không tốn token.

```bash
npm run demo     # xem đội xử lý một bài hỏng, từ lúc bị đánh trượt tới lúc rút ra bài học
npm run web      # mở website mẫu ở http://localhost:3000
```

Demo cố tình nộp một bài có hai lỗi. Agent chấm mở website bằng trình duyệt thật, điền form, bấm gửi, rồi cho **3,6/10**. Bản đã sửa được **10/10**.

![Bên trái: bảng lịch tràn khỏi màn hình điện thoại, vạch đỏ là mép màn hình. Bên phải: bản đã sửa vừa khít.](docs/anh/truoc-sau.png)

## Đội gồm những ai

```mermaid
flowchart TD
    B([Bạn]) <--> D[Điều phối]
    D <--> TK[Thiết kế]
    D <--> FE[Frontend]
    D <--> BE[Backend]
    D <--> KT[Kiểm thử]
    D <--> HT[Hạ tầng]
    D <-->|gửi bài, nhận điểm| CD[Chấm điểm]
    TK -.- P1[(playbook)]
    FE -.- P2[(playbook)]
    BE -.- P3[(playbook)]
    KT -.- P4[(playbook)]
    HT -.- P5[(playbook)]
    CD -.- P6[(playbook)]
    D -.- P0[(playbook)]
```

- **Mỗi agent chỉ ghi được vào phần của mình.** Frontend thử sửa file của Backend thì bị chặn. Luật nằm trong [`quyen.json`](.claude/hooks/quyen.json).
- **Agent chấm không sửa bài, và không nghe người làm giải thích.** Nó chỉ nhìn sản phẩm.
- **Bản giao kèo chung** [`giao-keo.json`](du-an/lop-hoc/giao-keo.json) ghi tên từng ô dữ liệu, để Frontend và Backend không hiểu lệch nhau.

## Playbook tự cập nhật thế nào

Agent được tự viết playbook, nhưng không được tự công nhận.

```mermaid
flowchart LR
    A[Xong việc thật,<br>đã có điểm] --> B[Agent viết đề xuất]
    B --> C{Của ai?}
    C -->|Chuyên gia| D[Cổng chấm lại<br>bài cũ và bài mới]
    D -->|Tốt hơn| E[Nhận, lưu phiên bản]
    D -->|Không hơn| F[Loại, giữ bản cũ]
    C -->|Agent chấm| G[Bạn duyệt]
    G --> E
```

Cổng tự chấm lại cả hai bài, không tin điểm agent tự khai. Playbook của agent chấm luôn phải qua bạn, nếu không nó có thể tự hạ chuẩn. Loại bài chưa chấm được bằng máy, như thiết kế, cũng chờ bạn.

```bash
npm run playbook -- danh-sach
npm run playbook -- quay-lai frontend/form-dang-ky.md
npm run playbook -- kiem-tra      # tìm playbook bị sửa lén
```

## Nên mở file nào trước

| Muốn biết | Mở |
| --- | --- |
| Điều phối làm việc ra sao | [`tao-website/SKILL.md`](.claude/skills/tao-website/SKILL.md) |
| Một agent trông thế nào | [`agents/cham-diem.md`](.claude/agents/cham-diem.md) |
| Một playbook trông thế nào | [`lap-chuyen-huong-https.md`](playbooks/ha-tang/lap-chuyen-huong-https.md) |
| Thang điểm trông thế nào | [`web-co-form.json`](playbooks/cham-diem/web-co-form.json) |
| Một dự án đi qua đội để lại những gì | [`du-an/lop-hoc/`](du-an/lop-hoc) |
| Phiếu điểm kèm ảnh | [`cham/ket-qua.md`](du-an/lop-hoc/cham/ket-qua.md) |

`du-an/lop-hoc/` được viết tay làm mẫu, chưa phải sản phẩm do đội agent tự làm. Lớp học và nội dung trong đó là bịa.

## Dùng với Claude Code

Mở Claude Code trong thư mục này rồi gõ:

```
/tao-website Làm website giới thiệu quán cà phê, có form đặt bàn
```

Đội sẽ dừng chờ bạn ba lần: duyệt yêu cầu, duyệt giao diện, duyệt lên bản chính thức.

Chép `cau-hinh.mau.json` thành `cau-hinh.json` và điền tên miền của bạn. File đó không bị đưa lên git. Token không ghi vào file nào cả.

## Còn thiếu gì

- Chạy trọn một website bằng agent thật.
- Nối với Coolify: `scripts/trien-khai.mjs` mới chỉ in ra kế hoạch.
- Repo mẫu Next.js và PostgreSQL. Website mẫu đang dùng Node thuần để chạy được ngay.
- Thang điểm chấm bằng máy cho thiết kế và hạ tầng.
- Hook không bắt được mọi cách ghi file bằng lệnh; `kiem-tra` sẽ phát hiện playbook bị đổi, nhưng không phát hiện mã trong `du-an/` bị ghi nhầm chủ.
