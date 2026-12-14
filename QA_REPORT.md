# BÁO CÁO NGHIỆM THU – SAFE QUEST 70

Thời điểm kiểm tra: cuối tháng 12/2026. Dự án chạy ở môi trường Windows (Node v22).
Website chính thức: `https://safequest70.netlify.app` (hiện chưa trả về do thiếu token deploy, xem mục G).

Phương pháp: kiểm tra bằng script (Node), audit nội dung bằng `_audit_560.js`, kiểm tra API bằng fetch,
và kiểm tra UI bằng trình duyệt thực tế (trang đăng nhập/đăng nhập/đăng ký, chọn ải, chọn đáp án,
điều hướng, đồng hồ, lưu tiến trình, admin). Ảnh 3D v4 được chụp bằng trình duyệt; đây báo cáo
chỉ mô tả kết quả đo được, người xem cần mở ảnh trong thư mục `draft3d/screenshots/`.

---

## A. NỘI DUNG

**Đã hoàn thành và kiểm tra**

- 560 tình huống, 70 ải × 8 mục; tổng 560. `_audit_560.js` báo: **560 tình huống, 0 lỗi**.
- ID đều theo thứ tự `s01q1` … `s70q8`, không trùng, không thiếu.
- Mỗi tình huống có: câu dẫn, tình huống, câu hỏi, 4 phương án A–D, hệ quả riêng của từng phương án, điểm (+10 / +5 / −5 / −10), và nút tiếp theo.
- Strict answer leak: **0/560** câu mẫu lộ đáp án trước khi chọn.
- Đáp án đúng: A 139 · B 141 · C 141 · D 139 (tổng 560).
- Câu hỏi: 433 câu mẫu unique; câu mẫu lặp nhiều nhất ~19 lần (không vi phạm quy tắc lặp).
- Điểm xanh dài nhất 149 ký tự/câu, trung bình 43,8 ký tự/câu.
- Hai file dữ liệu (`js/safe-data.js` và `deploy/js/safe-data.js`) khớp nhau (1.608.224 bytes mỗi file).

**Đã sửa nhưng chưa kiểm tra được**

- Chưa rà soát lại toàn bộ `risk`/`guidance` theo từng tình huống (có một số câu chung theo nhóm rating).
  → chờ duyệt nội dung.

---

## B. CỐT TRUYỆN

**Đã hoàn thành và kiểm tra**

- Luồng NÚT → LỰA CHỌN → HỆ QUẢ → NÚT TIẾP đã giữ; mỗi lựa chọn ghi nhận đúng một lần khi xác nhận.
- Sau khi xác nhận, mọi phương án bị vô hiệu hóa: không thể chọn lại / sửa lựa chọn đã xác nhận (test bằng DOM: tất cả `.option` đều disabled/locked).
- Nhánh kể chuyện thay đổi theo lựa chọn trước qua `leadIn`; mỗi ải vẫn liên tục 8 mục, cùng địa điểm/thời gian/nhân vật.
- Nhật ký trên hộp hệ quả cho 4 nhánh: NHÁNH AN TOÀN / NHÁNH CẨN TRỌNG / NHÁNH CẦN ĐIỀU CHỈNH / NHÁNH RỦI RO.
- Khi chọn phương án không an toàn (vàng/cam/đỏ), hộp **NHÁNH PHỤC HỒI · BƯỚC GỠ AN TOÀN** hiện hướng dẫn bước an toàn (đã kiểm tra bằng UI: chọn đáp án cam ở ải 3 hiện đúng).
- Đồng hồ: mỗi ải có segment riêng (startTime/segmentStart), không cộng dồn; sau kết thúc thời lượng không tăng khi chờ (test: durationMs 14414 → 14414 sau 2,3 giây).
- Chơi lại (nút replay) reset về 0 đáp án, điểm 0, stage 1/8.

**Chưa hoàn thành**

- Chưa có nhánh kết thúc sớm cho các tình huống "thực sự không thể tiếp" và chưa có mở rộng sâu theo từng lựa chọn riêng (luồng hiện tại là tuyến tính 8 câu/ải, mở rộng đã cân nhắc qua `leadIn`). Cần duyệt thêm nếu muốn nhánh thật theo yêu cầu.

---

## C. TÀI KHOẢN

**Đã hoàn thành và kiểm tra**

- Đăng ký thành công hiện đúng: "Chúc mừng! Tài khoản của bạn đã được tạo thành công. Hãy đăng nhập để bắt đầu hành trình SAFE QUEST 70."
- Sai mật khẩu hiện đúng: "Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại."
- Tài khoản trùng: trả về lỗi (409) và không tạo tài khoản trùng.
- Mật khẩu lưu bằng bcrypt (hash cost 12); không lưu mật khẩu dạng văn bản; không lưu mật khẩu trong LocalStorage (chỉ có key `safeQuest70.v1:uicheck...` cho tiến trình).
- Phiên: cookie HttpOnly, SameSite=Lax, Max-Age 7 ngày (local: secure=false vì dev HTTP).
- Khóa bí mật JWT có sẵn; secret demo cố định trong môi trường phát triển (cần thay bằng biến môi trường khi deploy thật).
- Chặn truy cập trang game (`/`, `/admin`, …) khi chưa đăng nhập → redirect `/login`; player vào `/admin` bị đưa về `/#home`.
- Đăng xuất → quay về trang đăng nhập; phiên cũ bị vô hiệu hóa sau logout.
- Test live: tạo 2 tài khoản, mỗi tài khoản giữ tiến trình riêng (A có best {1:80, 2:70}, unlocked 3; B null → sau đăng nhập B tiến trình riêng).
- Admin chỉ xóa tài khoản người chơi; chặn xóa self, chặn xóa tài khoản admin/teacher; xóa player cascade cả `progress:<id>` và `stage_attempts` của user đó (selftest 35/35 PASS).

**Mới sửa trong phiên cuối**

- Admin có thể xóa **một lượt chơi (kết quả attempt) riêng**: route `DELETE /api/admin/results/:id` (local server) và handler Netlify (`admin-results.js`) + redirect `netlify.toml` cho `/api/admin/results/*`.
- Test: admin xóa attempt → 200 `{ok:true,id}`; sau đó không còn trong danh sách; xóa id không tồn tại → 404; player → 403; chưa đăng nhập → 401; id không phải số → 400.
- UI admin (`admin.html` + `js/admin.js`): bảng "Kết quả theo lượt chơi" có cột hành động với nút Xóa (chỉ admin) và handler xác nhận rồi gọi API.

---

## D. HỆ THỐNG TRÒ CHƠI

**Đã hoàn thiện và kiểm tra**

- Điểm: Xanh +10, Vàng +5, Cam −5, Đỏ −10 (đúng 1 lần mỗi lần xác nhận; không cộng trùng khi chuyển nút — test liveScore: +10, +5, −5, −10 theo thứ tự).
- Điểm được cộng ngay khi xác nhận (dù chưa bấm nút tiếp); chỉ hiển thị hệ quả khi bấm nút.
- Tổng điểm khớp lịch sử lựa chọn; điểm cuối ải chính xác (vd 8 đáp án xanh = 80; đạt ngưỡng ≥ 40 mới vượt ải).
- Điều kiện đạt ải không đổi (≥ 40).
- Lưu tiến trình: sau mỗi câu/ sau 700ms debounce PUT `/api/progress`; thêm `flushProgress()` trên `pagehide`/`beforeunload` để lưu ngay khi rời trang; test: chơi xong ải 4 rồi điều hướng đi nơi khác trước khi debounce xong vẫn thấy tiến trình 1–4 trên server.
- Reload trang giữ `cleared`, `best`, `unlocked`, `stageTimes`.
- Đăng xuất và đăng nhập lại khôi phục đúng dữ liệu của tài khoản (không trộn tiến trình).

**Mới sửa trong phiên cuối**

- Hộp hệ quả hiển thị nhãn nhánh + hướng dẫn bước an toàn khi chọn phương án không an toàn; CSS `.fb-branch` và `.recovery-box` đã thêm và đồng bộ `deploy/css/safe-style.css`.

---

## E. ĐỒ HỌA 3D (bản nháp `draft3d/`)

**Đã hoàn thiện và kiểm tra (trước, giữ nguyên qua phiên cuối)**

- Texture thủ công cho bối cảnh (gỗ/cỏ/nhựa đường/gạch/bảng/thảm), môi trường PMREM, bầu trời gradient, bóng mờ.
- Đạo cụ theo tình huống (`situationFeatures`): điện thoại, ví, cặp sách, quả bóng, xe đạp, ô tô, con chó, thuốc, lửa, nước, cầu thang, vật sắc, ổ điện, mũ, đồ ăn, chìa khóa, sách, nồi, biển báo, đám đông…; mỗi cảnh tối đa 3 đạo cụ, đặt theo phép đo NDC để nằm trong khung.
- 7 bối cảnh theo địa điểm thật (school 192 · street 104 · digital 104 · classroom 56 · kitchen 40 · home 40 · community 24).
- Quét toàn bộ 560 cảnh: **0 lỗi**, **0 đạo cụ ngoài màn hình**, FPS đo thật ~59,9/59,7; tối đa ~8.802 tam giác / ~108 draw call.
- Phản ứng lựa chọn: burst hạt + pulse mặt đất + đổi sắc thái theo mức rating; API `focus()`, `features()`, `debug()` (prop, weather, hero, bursts, pulses, reacting, fps, pixelRatio).
- Fallback WebGL: khi chặn WebGL, hiện `#noGl` "Trình duyệt của bạn chưa bật WebGL…", nội dung tình huống và 4 đáp án vẫn dùng được (test bằng `draft3d/_qa-nogl.html`).
- `prefers-reduced-motion`: tắt tự xoay camera, giảm biên độ chuyển động; hiệu ứng hoa bị tắt hoàn toàn khi thiết bị yêu cầu giảm chuyển động.

**Mới cập nhật trong phiên cuối**

- `draft3d/README.md` được viết lại mô tả bản v4 (texture thủ tục, đạo cụ theo tình huống, phản ứng, API, danh sách ảnh `v4-*`).
- Ảnh duyệt v4 (7 file, tất cả JPEG hợp lệ `FF D8 FF`): `v4-o-dien`, `v4-bep-khoi`, `v4-khong-gian-so`, `v4-san-truong-bong`, `v4-mua-cong-dong`, `v4-duong-pho-xe-dap`, `v4-phan-ung-dung` (phản ứng chọn đúng).

**Chưa hoàn thành**

- Bản nháp 3D chưa được tích hợp vào website chính thức (chưa đưa vào `deploy/`) — cần duyệt.
- Không thể xem ảnh bằng mắt trong quá trình (mô hình không hỗ trợ đầu vào hình ảnh) — cần user mở `draft3d/screenshots/v4-*.jpeg`.

---

## F. GIAO DIỆN VÀ HIỆU ỨNG

**Đã hoàn thiện và kiểm tra**

- Hiệu ứng hoa: trên trang chủ có `#petal-layer` với pointer-events:none, z-index 4 (không che chữ/nút); đo được 13 cánh hoa + 6 vì sao rơi (mật độ hợp lệ, chậm).
- Responsive: test ở 360/390/768/1280/1440 px trên các màn hình home/map/tổng kết: không tràn layout (scrollWidth ≤ viewport, chỉ dư scrollbar ~9–13 px).
- Sửa trong phiên cuối: dưới 560 px, ẩn `#adminLink` để thanh trên không tràn ngang ở màn hình nhỏ (đã test: không còn overflow ở 360/390 cho admin).
- Các trang kiểm tra: đăng nhập, đăng ký, trang chủ, chọn ải, màn chơi, kết quả, admin.

**Chưa hoàn thành**

- Chưa kiểm tra âm thanh (dự án không có tài nguyên âm thanh nào).

---

## G. TRIỂN KHAI

**Đã hoàn thành và kiểm tra**

- Toàn bộ file root đã `node --check` pass: `server.js`, `js/safe-app.js`, `js/safe-data.js`, `js/auth.js`, `js/register.js`, `js/admin.js`, `js/petals.js`, `draft3d/sim3d.js`, `netlify/lib/_lib.js`, `netlify/functions/admin-users.js`, `netlify/functions/admin-results.js`.
- `deploy/` đồng bộ root: html/css/js không còn diff (đã kiểm tra bằng SHA256).
- Selftest Netlify Functions: **35/35 PASS** (đăng ký/đăng nhập/sai mật khẩu/phiên cookie/tiến trình riêng/xóa player/cascade/chặn self-admin/xóa qua URL).
- Server local (Express + SQLite) và server 3D draft đang chạy (`http://localhost:8787`, `http://localhost:8099/draft3d/`).
- Mới thêm: `DELETE /api/admin/results/:id` (local + Netlify + UI admin).

**Bị chặn do thiếu quyền/cấu hình**

- Deploy thật lên `https://safequest70.netlify.app`: **chặn** — chưa có `NETLIFY_AUTH_TOKEN` (netlify CLI "Not logged in"), site hiện trả **404**. Cần người có quyền Netlify tạo token PAT tại `https://app.netlify.com/user/applications#personal-access-tokens`, rồi chạy `_deploy_prod.ps1`. Sau deploy cần kiểm tra: `/login`, `/register`, `/api/me`, đăng nhập, chọn ải, điểm, lưu tiến trình, xóa player, đồ họa 3D.

---

## Kết luận theo yêu cầu phân loại

- **Đã hoàn thành và kiểm tra**: toàn bộ nội dung 560 (0 lỗi), tài khoản/bảo mật, điểm/đồng hồ/tiến trình, selftest Netlify 35/35, kiểm tra responsive, hiệu ứng hoa, fallback WebGL, nút xóa lượt chơi của admin (mới), đồng bộ deploy.
- **Đã sửa nhưng chưa kiểm tra được**: rà soát lại `risk`/`guidance` theo từng tình huống; duyệt ảnh 3D bằng mắt (model không đọc ảnh).
- **Chưa hoàn thành**: nhánh phân nhánh sâu theo từng lựa chọn (không có kết thúc sớm/mở rộng riêng), tích hợp bản 3D v4 vào website chính, deploy production (thiếu token).
- **Bị chặn do thiếu quyền/cấu hình**: deploy production (thiếu `NETLIFY_AUTH_TOKEN`).

## Tệp đã thay đổi trong phiên cuối

- `js/safe-app.js` (+ `deploy/js/safe-app.js`): nhãn nhánh, hộp phục hồi bước an toàn, lưu tiến trình ngay khi rời trang.
- `css/safe-style.css` (+ `deploy/css/safe-style.css`): `.fb-branch`, `.recovery-box`; ẩn `#adminLink` ≤560px.
- `server.js`: route `DELETE /api/admin/results/:id`.
- `netlify/lib/_lib.js`: thêm `deleteAttempt`.
- `netlify/functions/admin-results.js`: hỗ trợ GET/DELETE.
- `netlify.toml`: thêm redirect `/api/admin/results/*`.
- `js/admin.js` (+ `deploy/js/admin.js`): nút Xóa lượt chơi.
- `admin.html` (+ `deploy/admin.html`): cột hành động.
- `draft3d/README.md`: mô tả bản v4.
- Tạo `qa/responsive.html`, `qa/reduced.html`, `draft3d/_qa-nogl.html` (công cụ kiểm tra, không nằm trong `deploy/`).
