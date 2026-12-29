# Đồng Tu · máy chủ ElysianNode

Đồng Tu **3.6.7** cho **Vạn Kiếp Tu Tiên 0.3.6a**. Kho này chỉ dành cho máy chủ Node.js, nhánh mặc định `main`. [Bản người chơi và ghi công đầy đủ](https://github.com/longvuu/da-sac/tree/dong-tu) nằm ở kho riêng. **Tự mua bán chênh lệch cần cập nhật cả host và client 3.6.7**; host 3.6.4 chỉ có chế độ làm công cũ. Không cần tạo lại thế giới hoặc nhân vật.

## Cài lần đầu

1. Chọn Node.js 22 (tối thiểu 20), Git Repository `https://github.com/longvuu/dong-tu-elysiannode.git`, Branch `main`, Startup file `index.js`. Không cần tài khoản GitHub. Nếu dùng dòng lệnh trong thư mục **trống**: `git clone https://github.com/longvuu/dong-tu-elysiannode.git .`
2. Sau khi clone, giải nén **gói riêng của chủ host** `dong-tu-elysian-private.zip` ngay cạnh `index.js`. Cần thấy `admin.json` và `runtime/game.js`. Gộp nội dung `runtime` với thư mục có sẵn, không thay cả thư mục. Không chia sẻ ZIP này. Nếu thiếu gói riêng, máy chủ sẽ dừng và báo tên file thiếu.
3. Bật cài dependencies của panel hoặc chạy `npm ci --omit=dev`. Khởi động bằng `node index.js` hoặc `npm start`. Server dùng `SERVER_PORT` của panel nếu không có `DT_PORT`. Qua Internet nên dùng WSS.

## Chuyển từ ZIP hoặc cập nhật

Dừng máy chủ, sao lưu toàn bộ trước khi đổi. Không cài lại panel lên thư mục chứa bản lưu. Với host ZIP cũ, clone vào thư mục trống trước, chép lại **admin.json cũ**, `the-gioi-goc.json` và các bản dự phòng, `nhan-vat-goc/`, `ma-the-gioi-goc.json` và chứng chỉ TLS nếu có, rồi mới chạy lần đầu. Nếu đã đặt `DT_DATA`, giữ nguyên đường dẫn tới dữ liệu.

**3.6.7 cần game 0.3.6a**. Với host 3.6.4 đã chạy game 0.3.6a, dừng host, sao lưu rồi giải nén gói cập nhật tối thiểu 3.6.4 → 3.6.7 và ghi đè đúng các file trong gói, rồi khởi động lại. Gộp thư mục, không xóa `runtime`, không thay `admin.json` và không chép đè dữ liệu thế giới, tài khoản, nhân vật hoặc chứng chỉ TLS. Không cần tạo thế giới mới hay tải lại bộ game.

Nếu cập nhật bằng Git, kéo mã công khai mới và dùng đúng phần runtime mod đi kèm; giữ nguyên các file game trong gói riêng. Với host còn ở game 0.3.5l, cần bộ runtime game 0.3.6a tương ứng trước khi chạy. Không dùng lại runtime 0.3.5l. Khi chuyển game lần đầu, máy chủ sao lưu thế giới và nhân vật cũ vào `truoc-0.3.6a-…`. Dùng cùng phiên bản mod và game trên mọi thiết bị.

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

Người chơi mở **PvP trên bản đồ** trong Đồng Tu và mời đạo hữu cùng vị trí; cần bên kia đồng ý. Host xử lý các lượt trên bản sao chiến đấu, không ghi thiệt hại vào nhân vật thật hoặc tiêu hao vật phẩm, linh thạch. Không đồng thời giao dịch, trợ chiến, tự mua bán hoặc sẵn sàng đồng tu. Dùng host và client 3.6.7.

Ngoại hình được đổi qua **Sửa Tạo hình** trong Đồng Tu (hoặc **K → Tạo hình**) rồi **Lưu cho kiếp này** khi đã cài Chân Dung. Máy chủ chỉ nhận lựa chọn ngoại hình được hỗ trợ, kiểm tra và lưu trước khi xác nhận; không nhận chỉ số hoặc bản lưu nhân vật từ máy khách. Người chơi cần đợi xác nhận trước khi rời phòng hay đổi thiết bị. Bản client công khai không kèm mã hoặc hình ảnh Chân Dung; cài riêng [bản của Julytus](https://github.com/Julytus/Myriad-Fates-Mod/tree/chan-dung-tao-hinh) theo hướng dẫn tác giả trên từng thiết bị. Không đưa kho ảnh vào repository hoặc gói cập nhật host.

## Tự mua bán chênh lệch

Mở **Đồng Tu → Tự mua bán** trong client 3.6.7. Máy chủ tìm tuyến mua rẻ/bán có lời giữa các tiệm theo giá và độ ngập chợ thực của game, điều khiển đi đường và mua/bán bằng các thao tác game rồi lưu sau mỗi thao tác. Chỉ bán lượng hàng auto vừa mua, giữ nguyên đồ có sẵn. Lãi ước tính được kiểm lại khi tới tiệm; nếu không thể bán không lỗ thì giữ hàng trong túi và dừng khi không còn nơi bán phù hợp.

Chủ kế hoạch đặt vốn, tiền/thọ nguyên giữ lại, bán kính đi mua/bán, lãi tối thiểu, lượng hàng và số chuyến. Gặp biến cố cần lựa chọn, trận đánh, thao tác khác, giao dịch/trợ chiến hoặc mất kết nối thì dừng; không chạy offline hay tự bật lại sau khi khởi động host. Chi phí duy trì và rủi ro đi đường vẫn áp dụng. Đây là bản thay cho tự làm công bị hiểu nhầm ở các bản trước, không phát tiền hoặc tăng chỉ số.

## Ghi công

**longvuu** — Đồng Tu. **Hải Quân** — Vạn Kiếp Tu Tiên, API và mod mẫu. **Minhndt3 · Kỹ Sư Claude** — Trợ Lý VKTT 7.12.4, tham khảo cơ chế Auto Buôn Bán. **Thiên Huyên** — Linh Điền Quản Gia 1.1.0, Đa Duyên Đạo Lữ 1.5.2. **ChatGPT** — Tông Môn Mở Rộng 0.7.11. **Kdarknessk** — Trợ lý Vạn Kiếp 8.97.0, ý tưởng Tool gốc **huuhoang1325-beep**. **Mèo Lão Tổ · Group Vạn Kiếp Tu Tiên** — Trợ Lý Mèo 5.6.6. Hai bộ trợ lý được gộp thành Dịch Tiên Bí Thuật trên client, không kèm Hub. Bản cộng đồng; quyền với từng phần thuộc về tác giả tương ứng. Nhánh này không phân phối bộ game, thông tin quản trị hoặc dữ liệu người chơi.
