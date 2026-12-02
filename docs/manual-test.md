# Test tay

Checklist để tự kiểm tra `match_jobs` trong một phiên DSH. Mỗi mục ghi câu lệnh
dán vào khung chat và kết quả mong đợi. Không cần công cụ ngoài.

Ghi chú chung:

- Plugin đang được cài dạng **link** tới thư mục này. Sửa file trong `src/` xong thì
  module đã nạp vẫn là bản cũ: gỡ rồi cài lại bundle (hoặc khởi động lại DSH) mới
  thấy code mới.
- `cvPath` nên là đường dẫn tuyệt đối. Đường dẫn tương đối được hiểu theo thư mục
  làm việc của tiến trình DSH, không chắc là workspace.
- Mọi test đều gọi mạng thật qua nhà cung cấp tìm kiếm của DSH; không có chế độ
  offline.

## 0. Chuẩn bị một CV

Sao chép `tests/fixtures/cv-backend.md` ra workspace và sửa thành CV của bạn, hoặc
dùng CV có sẵn dạng `.md`/`.txt`. CV phải là UTF-8, dưới 200.000 ký tự.

## 1. Đường đi chính (happy path)

> Tìm giúp tôi 4 job backend ở Hồ Chí Minh phù hợp với CV
> `D:\duong\dan\cv.md`, tải tối đa 4 tin, dùng 2 truy vấn.

Mong đợi:

- Dòng đầu: số truy vấn, số nguồn, số JD tải được.
- Dòng `Hồ sơ nhận diện:` có vai trò, cấp bậc, số năm, vài kỹ năng chính, thành phố.
- Danh sách `1. [điểm/100 · mức] Tiêu đề — Công ty (nguồn)`, mỗi tin có kỹ năng
  khớp, kỹ năng còn thiếu, lý do, URL.
- Điểm giảm dần từ trên xuống.
- Nếu board chặn tải trang: có dòng `Điểm trừ: chỉ đọc được mô tả tìm kiếm…` và
  cảnh báo nêu tên miền bị lỗi — đây là hành vi đúng, không phải bug.

## 2. Chế độ nhanh, rẻ

> Chạy `match_jobs` với `cvPath` như trên, `searchOnly: true`, `maxResults: 3`.

Mong đợi: không tải trang JD; có dòng `Lưu ý: chế độ searchOnly`; vẫn có danh sách
xếp hạng kèm cảnh báo điểm chỉ dựa trên mô tả tìm kiếm.

## 3. Dán CV trực tiếp

> Chấm giúp tôi CV này với 2 job backend: &lt;dán nội dung CV&gt;

Mong đợi: agent gọi `match_jobs` với `cvText` thay vì `cvPath`; kết quả tương tự mục 1.

## 4. Lỗi đầu vào (phải báo lỗi rõ ràng, không được treo)

| Thử | Mong đợi |
|---|---|
| Không đưa CV | `Cần đúng một trong hai: cvText … hoặc cvPath …` |
| Đưa cả `cvText` và `cvPath` | cùng thông báo trên |
| `cvPath` không tồn tại | `Không đọc được CV tại <đường dẫn tuyệt đối>: file không tồn tại.` |
| `maxResults: 99` | `maxResults phải trong khoảng 1-15.` |
| `seniority: "principal"` | liệt kê các giá trị hợp lệ |
| `remote: "yes"` (chuỗi) | `remote` bị coi là false, không lỗi — chỉ nhận boolean |

## 5. Không có kết quả phù hợp

> Tìm job "Kế toán trưởng" khớp với CV backend của tôi.

Mong đợi: danh sách rỗng hoặc toàn tin điểm thấp, kèm `Cảnh báo:` giải thích
(không đủ tin đạt ngưỡng / không có kết quả giống tin tuyển dụng). Không được im
lặng trả về danh sách rỗng vô nghĩa.

## 6. Yêu cầu ngoại ngữ

> Tìm job Java developer ở Hà Nội khớp CV của tôi.

Mong đợi: tin yêu cầu tiếng Nhật/Hàn có lý do `yêu cầu tiếng Nhật, CV không có` và
điểm bị kéo xuống rõ rệt (thành phần ngoại ngữ 0.2).

## 7. Ghi đè cấp bậc

> Chạy lại lần trước nhưng đặt `seniority: "senior"`.

Mong đợi: các lý do `lệch N cấp bậc` thay đổi so với lần trước; tin senior được
điểm cao hơn tương đối.

## 8. Chặn tải trang

> Chạy với `maxFetch: 4` trên thị trường Việt Nam.

Mong đợi (thực tế đã gặp): nhiều board trả HTTP 403; công cụ chuyển sang chấm từ mô
tả tìm kiếm và ghi `Không đọc được toàn văn JD từ: monster.com.vn (HTTP 403)…`.
Đây là hành vi đúng.

## 9. Giao diện Plugins

1. Mở **Plugins** trong DSH, tìm dòng **Tìm việc khớp CV** (bản tiếng Việt) hoặc
   **Job–CV matcher** (bản tiếng Anh).
2. Kiểm tra mô tả ngắn và icon (ô vuông xanh, kính lúp + dấu tick).
3. Mở chi tiết bundle: phải hiện nội dung `docs/DETAIL.md`, không có lỗi "Retry".
4. Tắt plugin → công cụ `match_jobs` biến mất khỏi phiên mới; bật lại → xuất hiện.
   (Trong phiên đang mở, danh sách công cụ có thể chỉ cập nhật ở lượt kế tiếp.)

## 10. Sửa code rồi thử lại

```powershell
# sau khi sửa src/*.js
cd plugins/job-cv-match
node --test tests/*.test.mjs
```

Rồi gỡ + cài lại bundle (Plugins UI hoặc `plugin_manager` remove/install) để nạp
module mới, sau đó chạy lại mục 1.

## Dấu hiệu plugin hỏng

- Tool không xuất hiện sau khi cài: thiếu service `web` trong profile, hoặc patch
  sai (`cordis.patch.yml`).
- Lỗi `Không tìm được nguồn nào…`: nhà cung cấp tìm kiếm chưa cấu hình/không xác
  thực được — kiểm tra phần web trong Settings của DSH.
- Toàn bộ tin có `Kỹ năng khớp: (trống)`: CV không nhận diện được kỹ năng — kiểm tra
  CV có tên công nghệ viết đúng (Node.js, TypeScript, PostgreSQL…).
