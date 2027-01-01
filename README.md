# Đồng Tu · máy chủ ElysianNode

Đồng Tu **3.6.13** cho **Vạn Kiếp Tu Tiên 0.3.7a**. Kho này chỉ dành cho máy chủ Node.js, nhánh mặc định `main`. [Bản người chơi và ghi công đầy đủ](https://github.com/longvuu/da-sac/tree/dong-tu) nằm ở kho riêng. **Cập nhật cả host và client 3.6.13**, dùng cùng bản game. Không cần tạo lại thế giới, tài khoản hoặc nhân vật.

## Cài lần đầu

1. Chọn Node.js 22 (tối thiểu 20), Git Repository `https://github.com/longvuu/dong-tu-elysiannode.git`, Branch `main`, Startup file `index.js`. Không cần tài khoản GitHub. Nếu dùng dòng lệnh trong thư mục **trống**: `git clone https://github.com/longvuu/dong-tu-elysiannode.git .`
2. Sau khi clone, giải nén **gói riêng của chủ host** `dong-tu-elysian-private.zip` ngay cạnh `index.js`. Cần thấy `admin.json` và `runtime/game.js`. Gộp nội dung `runtime` với thư mục có sẵn, không thay cả thư mục. Không chia sẻ ZIP này. Nếu thiếu gói riêng, máy chủ sẽ dừng và báo tên file thiếu.
3. Bật cài dependencies của panel hoặc chạy `npm ci --omit=dev`. Khởi động bằng `node index.js` hoặc `npm start`. Server dùng `SERVER_PORT` của panel nếu không có `DT_PORT`. Qua Internet nên dùng WSS.

Nếu log dừng ở /usr/local/lib/node_modules/ts-node/... với lỗi ts.sys.fileExists, launcher chưa chạy tới host. Đặt Startup command là **node index.js** và Main file là **index.js**. Gói host khóa typescript@5.9.3 để giữ tương thích với panel dùng ts-node; sau khi thay package.json và package-lock.json, chạy lại **npm ci --omit=dev** hoặc bật cài dependency khi khởi động. Không đổi dependency bằng npm audit fix --force để xử lý lỗi launcher.

## Nâng host 3.6.11 hoặc 3.6.12 lên 3.6.13 bằng ZIP

Dùng gói do chủ dự án cung cấp riêng: **Dong-Tu-Elysian-3.6.11-len-3.6.13.zip** nếu đang ở 3.6.11, hoặc **Dong-Tu-Elysian-3.6.12-len-3.6.13.zip** nếu đã ở 3.6.12. Hai gói lần lượt chỉ có 10 và 9 file mới hoặc khác nội dung. Đây là gói cập nhật cho host đã cài; không đăng ZIP lên GitHub vì có runtime game riêng.

1. Stop host trên Elysian và giữ bản sao lưu hiện có.
2. Upload đúng một gói, giải nén gộp và ghi đè trong thư mục chứa index.js. Giữ file không có trong ZIP; không xóa hoặc thay cả runtime/ hay node_modules/.
3. Gói không chứa admin.json, thế giới, tài khoản, nhân vật, mã thế giới hoặc TLS. Giữ nguyên các file đó và biến DT_DATA. Không Reset/Reinstall Server.
4. Start host. Log cần hiện **ĐỒNG TU 3.6.13 · Game 0.3.7a**. Trước khi nâng, host tự tạo bản sao thế giới và nhân vật tại **truoc-0.3.7a-…**. Bộ chuyển đổi của game nâng bản lưu nhân vật từ cấu trúc 14 lên 15 khi đăng nhập.
5. Người chơi cập nhật game lên **0.3.7a** và mod **Đồng Tu 3.6.13**, rồi đăng nhập tài khoản cũ. Muốn quay về game cũ sau khi đã chuyển dữ liệu cần phục hồi cả mã host cũ lẫn dữ liệu từ bản sao trước khi nâng.

Bản 3.6.13 sửa đồng bộ ngự linh, cơ duyên thủ vệ, khám phá và tu luyện tại tông môn xa; bổ sung lệnh phòng tập và trò chuyện hàng loạt. Đã kiểm tra đăng nhập lại, chuyển bản lưu cũ, PvP, trợ chiến và tự mua bán trên host đóng gói.

## Chuyển từ ZIP hoặc cập nhật

Dừng máy chủ, sao lưu toàn bộ trước khi đổi. Không cài lại panel lên thư mục chứa bản lưu. Với host ZIP cũ, clone vào thư mục trống trước, chép lại **admin.json cũ**, `the-gioi-goc.json` và các bản dự phòng, `nhan-vat-goc/`, `ma-the-gioi-goc.json` và chứng chỉ TLS nếu có, rồi mới chạy lần đầu. Nếu đã đặt `DT_DATA`, giữ nguyên đường dẫn tới dữ liệu.

**3.6.13 cần bộ runtime game 0.3.7a mới**. Chỉ Restart hoặc kéo mã Git không cập nhật được bộ game riêng. Dừng host, sao lưu, cập nhật mã máy chủ và gộp thư mục `runtime` từ gói game riêng 3.6.13 trước khi khởi động. Không thay `admin.json` cũ; không chép đè `the-gioi-goc.json`, `nhan-vat-goc/`, `ma-the-gioi-goc.json` hoặc chứng chỉ TLS. Không xóa cả thư mục `runtime`, không Reinstall Server.

Máy chủ hỗ trợ chuyển thế giới bản đồ gốc từ game 0.3.5/0.3.5l và 0.3.6–0.3.6h và 0.3.7 lên 0.3.7a. Trước khi chuyển, máy chủ sao lưu thế giới và nhân vật cũ vào `truoc-0.3.7a-…`, giữ tài khoản, mã thế giới và tiến độ. Bản lưu nhân vật được nâng cấp bằng bộ chuyển đổi của game khi đăng nhập. Bản đồ hoặc phiên bản không được hỗ trợ vẫn bị từ chối để tránh ghi sai dữ liệu. Dùng cùng phiên bản mod và game trên mọi thiết bị.

**Điện thoại:** game web HTTPS cần WSS. Dùng tên miền trỏ tới proxy TLS hỗ trợ WebSocket hoặc đặt `fullchain.pem` và `privkey.pem` trong thư mục dữ liệu rồi khởi động lại. Chia sẻ địa chỉ `wss://tên-miền:cổng` có chứng chỉ hợp lệ, không phải IP:cổng WS thường.

Bật Auto Update của panel nếu tùy chọn này dùng `git pull` khi khởi động; hoặc dừng server, chạy `git pull --ff-only` rồi `npm ci --omit=dev` và khởi động lại. Không dùng chế độ xóa file không được Git quản lý. Các lần cập nhật mã cùng bản game không cần tải lại gói riêng. Khi đổi phiên bản game, cần bộ game tương ứng; giữ nguyên cấu hình quản trị.

## Kết nối điện thoại qua WSS

Game web HTTPS không thể kết nối `ws://IP:cổng`. Nếu cổng trả HTTP `426 Upgrade Required` nhưng bắt tay HTTPS lỗi TLS, đó là cổng WS thường, chưa phải WSS. Chỉ thêm `wss://` vào địa chỉ hoặc cập nhật client không bật được TLS trên máy chủ; không tắt bảo mật trình duyệt để khắc phục.

Chủ host chọn một trong hai cách, giữ nguyên thế giới và nhân vật:

- **TLS trực tiếp:** đặt `fullchain.pem` và `privkey.pem` trong thư mục dữ liệu (`DT_DATA` nếu có, nếu không là thư mục chứa `server.cjs`), rồi khởi động lại. Chứng chỉ phải còn hạn, có đủ chuỗi và khớp tên miền/IP người chơi nhập; chứng chỉ tự ký không được trình duyệt tin cậy mặc định. Không chia sẻ khóa riêng.
- **Proxy WSS:** trỏ tên miền tới máy có proxy TLS hỗ trợ WebSocket. Ví dụ Caddy ở cùng máy với host WS cổng 26880:

  ```caddyfile
  dong-tu.example.com {
      reverse_proxy 127.0.0.1:26880
  }
  ```

  Thay tên miền mẫu bằng tên miền của chủ host và cổng 26880 bằng cổng WS thực tế. Caddy cần truy cập được host, tên miền trỏ đúng và cổng 80/443 mở để cấp chứng chỉ tự động. Người chơi nhập `wss://tên-miền-thật` (mặc định 443), không nhập cổng WS phía sau proxy. Nếu proxy không ở cùng máy, dùng địa chỉ backend đúng và bảo vệ đường nối đó.

Nếu chỉ có panel thuê host, không có quyền đặt proxy/chứng chỉ hoặc mở cổng, yêu cầu nhà cung cấp cấp **địa chỉ WSS và chứng chỉ TLS hợp lệ cho cổng game WebSocket**. Địa chỉ WSS của console quản trị không phải địa chỉ game. Cấu hình WSS không yêu cầu reset dữ liệu, tạo tài khoản mới hoặc thay gói runtime game.

## PvP và ngoại hình

Người chơi mở **PvP trên bản đồ** trong Đồng Tu và mời đạo hữu cùng vị trí; cần bên kia đồng ý. Host xử lý các lượt trên bản sao chiến đấu, không ghi thiệt hại vào nhân vật thật hoặc tiêu hao vật phẩm, linh thạch. Không đồng thời giao dịch, trợ chiến, tự mua bán hoặc sẵn sàng đồng tu. Dùng host và client 3.6.13.

Ngoại hình được đổi qua **Sửa Tạo hình** trong Đồng Tu (hoặc **K → Tạo hình**) rồi **Lưu cho kiếp này** khi đã cài Chân Dung. Máy chủ chỉ nhận lựa chọn ngoại hình được hỗ trợ, kiểm tra và lưu trước khi xác nhận; không nhận chỉ số hoặc bản lưu nhân vật từ máy khách. Người chơi cần đợi xác nhận trước khi rời phòng hay đổi thiết bị. Bản client công khai không kèm mã hoặc hình ảnh Chân Dung; cài riêng [bản của Julytus](https://github.com/Julytus/Myriad-Fates-Mod/tree/chan-dung-tao-hinh) theo hướng dẫn tác giả trên từng thiết bị. Không đưa kho ảnh vào repository hoặc gói cập nhật host.

## Tự mua bán chênh lệch

Mở **Đồng Tu → Tự mua bán** trong client 3.6.13. Máy chủ tìm tuyến mua rẻ/bán có lời giữa các tiệm theo giá và độ ngập chợ thực của game, điều khiển đi đường và mua/bán bằng các thao tác game rồi lưu sau mỗi thao tác. Chỉ bán lượng hàng auto vừa mua, giữ nguyên đồ có sẵn. Lãi ước tính được kiểm lại khi tới tiệm; nếu không thể bán không lỗ thì giữ hàng trong túi và dừng khi không còn nơi bán phù hợp.

Chủ kế hoạch đặt vốn, tiền/thọ nguyên giữ lại, bán kính đi mua/bán, lãi tối thiểu, lượng hàng và số chuyến. Gặp biến cố cần lựa chọn, trận đánh, thao tác khác, giao dịch/trợ chiến hoặc mất kết nối thì dừng; không chạy offline hay tự bật lại sau khi khởi động host. Chi phí duy trì và rủi ro đi đường vẫn áp dụng. Đây là bản thay cho tự làm công bị hiểu nhầm ở các bản trước, không phát tiền hoặc tăng chỉ số.

## Ghi công

**longvuu** — Đồng Tu. **Hải Quân** — Vạn Kiếp Tu Tiên, API và mod mẫu. **Minhndt3 · Kỹ Sư Claude** — Trợ Lý VKTT 7.12.4, tham khảo cơ chế Auto Buôn Bán. **Thiên Huyên** — Linh Điền Quản Gia 1.1.0, Đa Duyên Đạo Lữ 1.5.2. **ChatGPT** — Tông Môn Mở Rộng 0.7.11. **Kdarknessk** — Trợ lý Vạn Kiếp 8.97.0, ý tưởng Tool gốc **huuhoang1325-beep**. **Mèo Lão Tổ · Group Vạn Kiếp Tu Tiên** — Trợ Lý Mèo 5.6.6. Hai bộ trợ lý được gộp thành Dịch Tiên Bí Thuật trên client, không kèm Hub. Bản cộng đồng; quyền với từng phần thuộc về tác giả tương ứng. Nhánh này không phân phối bộ game, thông tin quản trị hoặc dữ liệu người chơi.
