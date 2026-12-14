# SAFE QUEST 70 — Hành trình chinh phục 70 ải an toàn

Website game giáo dục kỹ năng sống dành cho học sinh THCS. Sản phẩm hoàn chỉnh, chạy ngay không cần cài đặt hay kết nối Internet.

## 1. Chạy website

### Cách A — Nhanh nhất
Mở trực tiếp `index.html` bằng Chrome / Edge / Firefox.

### Cách B — Khuyến nghị (localStorage bền chắc trên mọi trình duyệt)
Chạy file `start_local.bat`, sau đó truy cập `http://127.0.0.1:8765/`.

Script dùng Python portable có sẵn trong `_tools/python` (đã đóng gói trong thư mục dự án).

### Đăng lên mạng

Có 2 trường hợp:

1. **Chỉ website game không đăng nhập:** có thể deploy thư mục `deploy` lên GitHub Pages, Netlify hoặc Vercel như static site.
2. **Đầy đủ đăng nhập, database và Excel:** không thể chỉ deploy thư mục tĩnh lên Netlify. Cần chạy đồng thời một máy chủ Node.js có SQLite và cấu hình Netlify proxy `/api/*` về máy chủ đó.

Hiện tại URL `https://safequest70.netlify.app/#game` đang là frontend tĩnh. Toàn bộ thư mục `deploy` hiện chưa chứa trang đăng nhập/backend mới. Chỉ deploy lại code tĩnh khi chưa dùng tính năng tài khoản.

## 2. Cấu trúc dự án

```
safe-quest-70/
├── index.html                  Khung ứng dụng, các màn hình và modal
├── css/safe-style.css          Toàn bộ giao diện, hoạt cảnh, hiệu ứng, responsive
├── js/safe-data.js             Dữ liệu tĩnh: 70 ải + 560 tình huống (1,72 MB)
├── js/safe-app.js              Logic: điều hướng, chấm điểm, lưu trữ, huy hiệu, chứng nhận
├── _build_data.py              Bộ biên soạn/sinh nội dung + kiểm tra trùng lặp
├── _tools/python/              Python portable dùng để sinh dữ liệu/chạy server local
├── start_local.bat             Khởi động máy chủ local
└── README_SAFE_QUEST.md        Tài liệu này
```

Dữ liệu được tách hoàn toàn khỏi giao diện. Muốn chỉnh sửa nội dung: sửa các ngân hàng nội dung trong `_build_data.py`, chạy lại:

```
_tools\python\python.exe _build_data.py
```

File `js/safe-data.js` sẽ được tạo lại kèm kiểm tra: đúng 70 ải, 560 tình huống, mỗi ải 8 câu, mỗi câu đủ 4 phương án với đúng 1 xanh / 1 vàng / 1 tím / 1 đỏ, không trùng lặp tiêu đề, bối cảnh+câu hỏi hay toàn bộ bộ phương án. Bộ sinh còn tự kiểm tra mạch truyện: 70 sự kiện gốc khác nhau, 8 bước của một ải luôn cùng địa điểm, đúng thứ tự "mở đầu → phản ứng → phát triển → chi tiết mới → nguy cơ tăng → chờ người lớn → người lớn đến → kết thúc", và không còn placeholder chưa điền.

## 3. Cơ chế đã triển khai

- 7 chặng × 10 ải = 70 ải; 8 tình huống/ải = 560 tình huống; độ khó tăng dần theo chiều sâu tư duy.
- **Mỗi ải là một câu chuyện hoàn chỉnh, không phải 8 cảnh ghép:** 70 ải có 70 sự kiện gốc riêng. Mở đầu giới thiệu rõ thời gian, địa điểm, "Em" và một người bạn đồng hành có tên; sau đó 7 bước tiếp nối cùng một sự kiện, cùng một địa điểm, thời gian liên tục: phản ứng → diễn biến mới → chi tiết bất thường → nguy cơ tăng lên → gọi và chờ người lớn → người lớn đến xử lý → kết thúc, rút bài học. Người lớn chỉ xuất hiện ở cuối vì em đã gọi, không tự nhiên xuất hiện. Không đổi địa điểm, không thêm nhân vật vô lý, không lời thoại vô ngữ cảnh. Đoạn nối trước mỗi tình huống thay đổi theo màu lựa chọn ở câu trước và nhắc lại hậu quả của lựa chọn đó.
- Chấm điểm: 🟢 Xanh lá +10, 🟡 Vàng +5, 🟣 Tím -5 (bậc -5, đổi từ cam theo yêu cầu giao diện), 🔴 Đỏ -10. Mỗi câu chỉ có một phương án tối ưu.
- **Không quay lại/sửa đáp án:** đáp án được ghi nhận và lưu ngay khi xác nhận. Không có nút quay lại câu trước, không chọn lại từng câu; nút Back của trình duyệt bị khóa trong suốt lượt chơi.
- **Chỉ tổng kết sau đủ 8 tình huống.** Sau mỗi lựa chọn chỉ hiện: màu tương ứng, điểm cộng/trừ và một câu giải thích ngắn. Không lộ đáp án đúng, không hiện giải thích nguy cơ/hướng dẫn dài ở từng câu.
### Điều kiện vượt ải (cập nhật)

- Mỗi ải là một câu chuyện gồm **8 tình huống liên tiếp**. Lựa chọn trước ảnh hưởng đến diễn biến tình huống sau.
- Đáp án được ghi nhận ngay, **không thể quay lại hay sửa lại**. Chỉ được xem tổng kết sau khi trả lời đủ 8 tình huống.
- Tối đa **80 điểm**. Cần **từ 40 điểm trở lên** mới vượt ải. (Không có điều kiện loại trừ theo màu đỏ.)
- Tiến trình tự động lưu sau mỗi câu trả lời. Nút quay lại của trình duyệt bị khóa trong lượt chơi.
- Chỉ được chơi lại toàn bộ ải từ tình huống 1/8 sau khi hoàn thành lượt chơi và xem kết quả tổng kết.
- Tổng kết gồm: tổng điểm/80, số câu đúng hướng an toàn, số câu khá an toàn, số câu chưa phù hợp/nguy hiểm, đánh giá khả năng xử lý, nhận xét và bài học rút ra từ câu chuyện.
- Chỉ sau tổng kết mới có nút **chơi tiếp ải** (khi đạt) hoặc **chơi lại toàn bộ ải từ 1/8**; không tồn tại chơi lại riêng lẻ từng tình huống.
- Khóa các phương án sau khi xác nhận; không cho chọn nhiều đáp án; không lộ đáp án trước khi chọn. Hiện điểm tạm tính nhưng chưa mở bảng tổng kết.
- Bản đồ 70 ô với 4 trạng thái (đã qua / mở khóa / cần thử lại / khóa), chặn truy cập ải chưa mở.
- Lưu tự động bằng `localStorage` sau mỗi câu trả lời: ải mở khóa, điểm cao nhất từng ải, lượt chơi đang dở, thống kê màu, tên học sinh. Tổng điểm được tính từ điểm tốt nhất từng ải nên không tăng hai lần khi tải lại trang.
- 7 huy hiệu, bảng thành tích đầy đủ 10 chỉ số, tỷ lệ an toàn = số xanh / tổng lượt chọn.
- Màn hình chiến thắng: pháo giấy, chứng nhận điện tử có tên, tải PNG, in, xem lại hành trình.
- Âm thanh WebAudio (có thể tắt), hiệu ứng mô phỏng theo 6 bối cảnh (học đường, cộng đồng, mạng, đường phố, gia đình, tổng hợp), giao diện thích ứng máy tính/tablet/điện thoại.

## 4. Kết quả kiểm thử (đã thực hiện trên trình duyệt thật)

| Tình huống kiểm thử | Kết quả |
|---|---|
| Tổng số ải / tình huống / mỗi ải 8 câu | 70 / 560 / đạt |
| 70 sự kiện gốc khác nhau; mỗi ải 8 bước đúng trình tự, cùng một địa điểm | đạt |
| Nhân vật mở đầu đúng tên, không lặp vai trò, không đổi cảnh đột ngột | đạt |
| Bậc -5 hiển thị đúng 🟣 Tím: luật chơi, phản hồi, biểu đồ, thống kê, CSS | đạt |
| 560 id, 560 bối cảnh+câu hỏi, 560 bộ phương án đều duy nhất | đạt |
| 50 điểm (≥ 40) → qua ải, mở ải kế tiếp | đạt |
| 40 điểm đúng ngưỡng → qua ải | đạt |
| 35 điểm → không qua, đánh dấu cần thử lại | đạt |
| 45 điểm → qua ải theo ngưỡng 40 | đạt |
| 80 điểm → qua ải, lưu điểm cao nhất 80 | đạt |
| Chọn đỏ ở câu 1 → vẫn chơi đủ 8 câu, 60 điểm → qua ải (đỏ không còn làm trượt) | đạt |
| Chọn đỏ ở câu 8 → chơi đủ 8 câu, 60 điểm → qua ải | đạt |
| Phản hồi sau mỗi câu chỉ có màu + điểm + câu giải thích ngắn (không lộ đáp án/giải thích dài) | đạt |
| Tình huống 2 trở đi hiện đoạn nối thay đổi theo màu câu trước | đạt |
| Chơi lại ải → lượt chơi mới từ 1/8, 0 câu trả lời | đạt |
| Ải chưa mở khóa → bị chặn, có thông báo | đạt |
| Tải lại trang giữa ải → đúng ải, đúng số câu, đoạn nối cốt truyện giữ nguyên, thống kê không nhân đôi | đạt |
| Nút Back trình duyệt → bị chặn, vẫn ở đúng câu đang chơi | đạt |
| Chọn nhiều đáp án → chỉ 1 được chọn; các nút khóa sau xác nhận | đạt |
| Không có nút quay lại/sửa/chơi lại từng câu trong lượt chơi | đạt |
| Màn hình chung cuộc + lưu tên + chứng nhận + 110 hiệu ứng pháo giấy | đạt |
| Kiểm tra toàn bộ trường dữ liệu bắt buộc của 560 câu | 0 lỗi |

## 5. Lưu ý

- Không thu thập thông tin cá nhân nhạy cảm. Tên học sinh chỉ lưu trên thiết bị để in chứng nhận.
- Nút "ĐẶT LẠI HÀNH TRÌNH" trong Bảng thành tích luôn có bước xác nhận.
- Nếu dùng chung một thiết bị cho nhiều học sinh, mỗi trình duyệt/tài khoản sẽ có tiến trình riêng.

## 6. Chế độ tài khoản, máy chủ và Excel

Phiên bản này có thể chạy một máy chủ Node.js phục vụ frontend, đăng nhập, lưu kết quả SQLite và xuất báo cáo `.xlsx`.

### Cài đặt và chạy local

1. Cài Node.js 22.
2. Trong thư mục dự án chạy:

```powershell
npm install
npm start
```

3. Truy cập `http://127.0.0.1:8787/login`.

Tài khoản admin mặc định lần đầu chạy:

- Tên đăng nhập: `admin`
- Mật khẩu: `Admin@123`

Hãy đổi tài khoản/mật khẩu mặc định ngay sau lần đăng nhập đầu tiên bằng biến môi trường hoặc tạo tài khoản mới.

### Cấu hình tài khoản admin

Thiết lập biến môi trường trước khi chạy máy chủ:

```powershell
$env:SAFEQUEST_ADMIN_USER="admin"
$env:SAFEQUEST_ADMIN_PASSWORD="Mat-khau-rat-manh"
$env:SAFEQUEST_JWT_SECRET="Chuoi-bi-mat-ngau-nhien-it-nhat-32-ky-tu"
npm start
```

- `SAFEQUEST_ADMIN_USER`: tên đăng nhập admin ban đầu.
- `SAFEQUEST_ADMIN_PASSWORD`: mật khẩu admin ban đầu.
- `SAFEQUEST_JWT_SECRET`: khóa ký phiên đăng nhập. Không để mặc định trên server công khai.
- `SAFEQUEST_DATA_DIR`: thư mục lưu SQLite; mặc định là thư mục `data` trong dự án.
- `PORT`: cổng máy chủ; mặc định `8787`.

### Phân quyền

- `player`: đăng nhập và chơi game.
- `teacher`: xem kết quả tất cả học sinh và tải Excel.
- `admin`: tạo/sửa tài khoản, xem kết quả và tải Excel.

Mật khẩu được mã hóa bằng `bcrypt`. Phiên đăng nhập dùng cookie HttpOnly 12 giờ.

### Dữ liệu lưu server

Sau khi hoàn thành một ải, server lưu:

- Tài khoản người chơi.
- Số ải.
- Điểm.
- Trạng thái vượt/chưa vượt.
- Thời gian thực hiện.
- 8 lựa chọn A/B/C/D và màu nhận được.
- Thời điểm hoàn thành.

Database mặc định nằm tại `data/safe-quest.sqlite`.

### Xuất Excel

Giáo viên hoặc quản trị viên mở `http://127.0.0.1:8787/admin` và bấm `TẢI EXCEL .XLSX`.

File xuất gồm:

- Mã lượt chơi.
- Tên đăng nhập và họ tên.
- Số ải, điểm, kết quả, thời gian.
- Số lựa chọn xanh, vàng, tím, đỏ.
- Thời điểm chơi.

### Triển khai VPS

- Chạy bằng Node.js phía sau HTTPS/Nginx hoặc reverse proxy.
- Giữ thư mục `data` ở vị trí persistent và backup file SQLite định kỳ.
- Đặt `NODE_ENV=production` để bật cookie Secure.
- Đổi `SAFEQUEST_JWT_SECRET` trước khi chạy production.

Ví dụ:

```bash
NODE_ENV=production PORT=8787 SAFEQUEST_JWT_SECRET="chuoi-rat-dai-va-ngau-nhien" npm start
```

## 7. Cách deploy lại địa chỉ Netlify

### Chỉ cập nhật website game tĩnh

Dùng script hiện có:

```powershell
$env:NF_TOKEN="Netlify-Personal-Access-Token"
python _deploy_netlify.py
```

Script hiện deploy thư mục `deploy`, không deploy thư mục source có backend. Trước khi deploy phiếu tính đăng nhập, hãy sao chép các file mới vào `deploy` và dùng kiến trúc có server.

### Deploy đầy đủ tính năng tài khoản và Excel

Cần 2 phần:

1. **VPS backend:** chạy `server.js`, SQLite và API tại một địa chỉ HTTPS, ví dụ `https://api.safequest70.example.com`.
2. **Netlify frontend:** deploy các file tĩnh HTML/CSS/JS và tạo proxy để `/api/*` đi tới VPS.

Trên Netlify, tạo file `netlify.toml` trong thư mục publish:

```toml
[[redirects]]
  from = "/api/*"
  to = "https://api.safequest70.example.com/api/:splat"
  status = 200
  force = true
```

Sau đó cấu hình frontend gọi các API bằng đường dẫn tương đối `/api/...`. Cách này giữ login, cookie và Excel cùng tên miền `safequest70.netlify.app`, không cần cấu hình CORS.

Trên VPS backend cần:

- Ubuntu 22.04 hoặc mới hơn.
- Node.js 22.
- HTTPS và reverse proxy bằng Nginx.
- `PORT=8787`.
- `NODE_ENV=production`.
- `SAFEQUEST_JWT_SECRET` ngẫu nhiên mạnh.
- Thư mục `data` được backup và không được xóa khi cập nhật code.

Luồng chạy trên VPS:

```bash
npm install
NODE_ENV=production PORT=8787 SAFEQUEST_JWT_SECRET="chuoi-bi-mat-rat-dai" npm start
```

Sau khi backend hoạt động, cập nhật và deploy lại thư mục frontend lên Netlify. Không deploy file `data/safe-quest.sqlite` và `node_modules` lên Netlify.

### Lưu ý quan trọng

- Netlify static site không tự chạy `server.js`.
- SQLite không hoạt động trên Netlify Functions nếu không gắn database/disk cố định.
- Không đặt JWT secret hoặc mật khẩu admin trong source public.
- Với trang công khai, tài khoản `admin / Admin@123` phải được đổi ngay trước khi deploy.

## 8. Nguyên nhân và khắc phục đăng nhập trên Netlify

Nguyên nhân ban đầu là trang Netlify chỉ phục vụ file tĩnh, còn backend Node.js/SQLite chạy ở `127.0.0.1:8787`. Vì vậy `/api/auth/login` trên Netlify trả về `404` hoặc `502`.

Phiên bản Netlify hiện dùng:

- Netlify Function `auth-login.js` xác thực tài khoản.
- Netlify Function `auth-session.js` xác minh phiên đăng nhập từ cookie.
- JWT HttpOnly cookie, nên trình duyệt không đọc token bằng JavaScript.
- Tài khoản demo tĩnh: `admin` và `My123` được định nghĩa trong function.
- Các account/result function không gọi Netlify Blobs khi Blobs chưa được cấu hình, tránh lỗi `MissingBlobsEnvironmentError`.

Tài khoản kiểm thử:

- Admin: `admin / Admin@123`
- Học sinh: `My123 / 123456`

Sau khi deploy, đăng nhập tại `https://safequest70.netlify.app/login`. Tài khoản admin chuyển tới `/admin`; tài khoản học sinh chuyển tới `/#home`.

Lưu ý: khi chạy local bằng Node.js, source vẫn dùng SQLite tại `data/safe-quest.sqlite`. Khi chạy trên Netlify, account demo và kết quả serverless dùng session/function memory. Cần cung cấp Netlify Blobs hoặc database ngoài để lưu dữ liệu lâu dài qua các cold start.
