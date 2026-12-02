# Tìm việc khớp CV

Công cụ `match_jobs` dành cho agent: tìm tin tuyển dụng IT ở Việt Nam và xếp hạng
theo mức khớp với CV của bạn.

## Cách dùng

Yêu cầu agent trong khung chat, ví dụ:

> Tìm giúp tôi 5 job backend ở Hồ Chí Minh phù hợp với CV `cv.md`.

Agent sẽ gọi `match_jobs` với `cvPath` (hoặc `cvText` nếu bạn dán CV trực tiếp)
và trả về danh sách xếp hạng kèm đường dẫn tin gốc.

## Bạn nhận được gì

Mỗi tin trong danh sách có:

- **Điểm 0–100** và mức đánh giá (Rất phù hợp / Phù hợp / Cân nhắc / Ít phù hợp).
- **Kỹ năng khớp** với CV và **kỹ năng JD yêu cầu mà CV chưa có**.
- Lý do bằng tiếng Việt: cùng nhóm vai trò, cấp bậc, địa điểm, yêu cầu ngoại ngữ.
- Địa điểm, mức lương nếu tin đăng có nêu, và đường dẫn gốc.
- Một đoạn trích JD để bạn kiểm tra nhanh.

## Giới hạn cần biết

- Kết quả phụ thuộc nhà cung cấp tìm kiếm đang bật trong DSH.
- Một số trang tuyển dụng tải nội dung bằng JavaScript: những tin đó có thể bị
  chấm điểm thấp hoặc bị bỏ qua.
- Từ vựng kỹ năng tập trung vào ngành IT; JD mô tả kỹ năng mà không nêu tên thì
  không được tính điểm.
- Công cụ chỉ đọc và tìm kiếm: không ghi file, không ứng tuyển, không lưu CV.
- Hãy kiểm tra lại tin và JD gốc trước khi ứng tuyển; điểm số là gợi ý xếp hạng,
  không phải kết luận tuyển dụng.
