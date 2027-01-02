# Đồng Tu · máy chủ ElysianNode

Đồng Tu **3.7.0** cho **Vạn Kiếp Tu Tiên 0.3.7f**. Kho này chỉ dành cho máy chủ Node.js, nhánh mặc định `main`. [Bản người chơi và ghi công đầy đủ](https://github.com/longvuu/da-sac/tree/dong-tu) nằm ở kho riêng. **Cập nhật cả host và client 3.7.0**, dùng cùng bản game. Không cần tạo lại thế giới, tài khoản hoặc nhân vật.

## Cài lần đầu

1. Chọn Node.js 22 (tối thiểu 20), Git Repository `https://github.com/longvuu/dong-tu-elysiannode.git`, Branch `main`, Startup file `index.js`. Không cần tài khoản GitHub. Nếu dùng dòng lệnh trong thư mục **trống**: `git clone https://github.com/longvuu/dong-tu-elysiannode.git .`
2. Sau khi clone, giải nén **gói riêng của chủ host** `dong-tu-elysian-private.zip` ngay cạnh `index.js`. Cần thấy `admin.json` và `runtime/game.js`. Gộp nội dung `runtime` với thư mục có sẵn, không thay cả thư mục. Không chia sẻ ZIP này. Nếu thiếu gói riêng, máy chủ sẽ dừng và báo tên file thiếu.
3. Bật cài dependencies của panel hoặc chạy `npm ci --omit=dev`. Khởi động bằng `node index.js` hoặc `npm start`. Server dùng `SERVER_PORT` của panel nếu không có `DT_PORT`. Qua Internet nên dùng WSS.

Nếu log dừng ở /usr/local/lib/node_modules/ts-node/... với lỗi ts.sys.fileExists, launcher chưa chạy tới host. Đặt Startup command là **node index.js** và Main file là **index.js**. Gói host khóa typescript@5.9.3 để giữ tương thích với panel dùng ts-node; sau khi thay package.json và package-lock.json, chạy lại **npm ci --omit=dev** hoặc bật cài dependency khi khởi động. Không đổi dependency bằng npm audit fix --force để xử lý lỗi launcher.

## Nâng host 3.6.7–3.6.16 lên 3.7.0 bằng ZIP

Dùng **`Dong-Tu-Elysian-3.6.7-len-3.7.0.zip`** do chủ dự án cung cấp riêng. ZIP chỉ chứa file mới hoặc khác nội dung so với host 3.6.7; không kèm lại file giữ nguyên. Đây không phải gói cài mới; không đăng ZIP lên GitHub vì có runtime game riêng.

1. **Stop** host trên Elysian và tải bản sao lưu toàn bộ về máy.
2. Upload ZIP vào thư mục đang chứa `index.js`, giải nén **gộp và ghi đè các file chương trình** ngay tại đó, không tạo thêm thư mục lồng. Giữ mọi file không có trong ZIP; không xóa hay thay cả thư mục `runtime/` hoặc `node_modules/`.
3. Gói cập nhật các file cần đổi lên host 3.7.0 / runtime game 0.3.7f; dependencies và tài nguyên không đổi tiếp tục dùng bản có sẵn. Gói **không có `admin.json`, thế giới, tài khoản, nhân vật, mã thế giới, cấu hình hoặc TLS**: giữ nguyên các file đó và biến môi trường `DT_DATA` đang dùng. Không dùng gói cài mới hoặc `dong-tu-elysian-private.zip` để ghi đè quản trị cũ. **Không Reset/Reinstall Server.**
4. Bật cài dependencies trên panel hoặc chạy `npm ci --omit=dev` sau khi cập nhật `package.json` và `package-lock.json`. Gói khóa TypeScript 5.9.3 để tương thích với launcher của panel.
5. Start host bằng `node index.js`. Lần đầu chuyển game, host tự tạo thư mục sao lưu `truoc-0.3.7f-…` trước khi nâng dữ liệu. Người chơi cập nhật client lên **Đồng Tu 3.7.0 / game 0.3.7f**, đăng nhập bằng tài khoản cũ.

Giữ các sửa lỗi từ 3.6.16: khôi phục chữ nhật ký/thông báo/nhiệm vụ khi vào phòng, thao tác ngự linh, cơ duyên thủ vệ và đồng bộ vùng khám phá, tu luyện tại tông môn xa. Phòng tập, trò chuyện hàng loạt và Bảng tiếp tế tiếp tục được xử lý trên host.

## Chuyển từ ZIP hoặc cập nhật

Dừng máy chủ, sao lưu toàn bộ trước khi đổi. Không cài lại panel lên thư mục chứa bản lưu. Với host ZIP cũ, clone vào thư mục trống trước, chép lại **admin.json cũ**, `the-gioi-goc.json` và các bản dự phòng, `nhan-vat-goc/`, `ma-the-gioi-goc.json` và chứng chỉ TLS nếu có, rồi mới chạy lần đầu. Nếu đã đặt `DT_DATA`, giữ nguyên đường dẫn tới dữ liệu.

**3.7.0 cần bộ runtime game 0.3.7f mới**. Chỉ Restart hoặc kéo mã Git không cập nhật được bộ game riêng. Dừng host, sao lưu, cập nhật mã máy chủ và gộp thư mục `runtime` từ gói game riêng 3.7.0 trước khi khởi động. Không thay `admin.json` cũ; không chép đè `the-gioi-goc.json`, `nhan-vat-goc/`, `ma-the-gioi-goc.json` hoặc chứng chỉ TLS. Không xóa cả thư mục `runtime`, không Reinstall Server.

Máy chủ hỗ trợ chuyển thế giới bản đồ gốc từ game 0.3.5/0.3.5l, 0.3.6–0.3.6h và 0.3.7–0.3.7e lên 0.3.7f. Trước khi chuyển, máy chủ sao lưu thế giới và nhân vật cũ vào `truoc-0.3.7f-…`, giữ tài khoản, mã thế giới và tiến độ. Bản lưu nhân vật được nâng cấp bằng bộ chuyển đổi của game khi đăng nhập. Bản đồ hoặc phiên bản không được hỗ trợ vẫn bị từ chối để tránh ghi sai dữ liệu. Dùng cùng phiên bản mod và game trên mọi thiết bị.

Các thao tác mới của game 0.3.7f — đặt nhanh mảnh, giao hàng theo nhu cầu, chỉnh bộ trước trận và gọi trợ chiến — được chuyển thành lệnh để host xử lý bằng luật game.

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

Người chơi mở **PvP trên bản đồ** trong Đồng Tu và mời đạo hữu cùng vị trí; cần bên kia đồng ý. Host xử lý các lượt trên bản sao chiến đấu, không ghi thiệt hại vào nhân vật thật hoặc tiêu hao vật phẩm, linh thạch. Không đồng thời giao dịch, trợ chiến, tự mua bán hoặc sẵn sàng đồng tu. Dùng host và client 3.7.0.

Ngoại hình được đổi qua **Sửa Tạo hình** trong Đồng Tu (hoặc **K → Tạo hình**) rồi **Lưu cho kiếp này** khi đã cài Chân Dung. Máy chủ chỉ nhận lựa chọn ngoại hình được hỗ trợ, kiểm tra và lưu trước khi xác nhận; không nhận chỉ số hoặc bản lưu nhân vật từ máy khách. Người chơi cần đợi xác nhận trước khi rời phòng hay đổi thiết bị. Bản client công khai không kèm mã hoặc hình ảnh Chân Dung; cài riêng [bản của Julytus](https://github.com/Julytus/Myriad-Fates-Mod/tree/chan-dung-tao-hinh) theo hướng dẫn tác giả trên từng thiết bị. Không đưa kho ảnh vào repository hoặc gói cập nhật host.

## Tự mua bán chênh lệch

Mở **Đồng Tu → Tự mua bán** trong client 3.7.0. Máy chủ tìm tuyến mua rẻ/bán có lời giữa các tiệm theo giá và độ ngập chợ thực của game, điều khiển đi đường và mua/bán bằng các thao tác game rồi lưu sau mỗi thao tác. Chỉ bán lượng hàng auto vừa mua, giữ nguyên đồ có sẵn. Lãi ước tính được kiểm lại khi tới tiệm; nếu không thể bán không lỗ thì giữ hàng trong túi và dừng khi không còn nơi bán phù hợp.

Chủ kế hoạch đặt vốn, tiền/thọ nguyên giữ lại, bán kính đi mua/bán, lãi tối thiểu, lượng hàng và số chuyến. Gặp biến cố cần lựa chọn, trận đánh, thao tác khác, giao dịch/trợ chiến hoặc mất kết nối thì dừng; không chạy offline hay tự bật lại sau khi khởi động host. Chi phí duy trì và rủi ro đi đường vẫn áp dụng. Đây là bản thay cho tự làm công bị hiểu nhầm ở các bản trước, không phát tiền hoặc tăng chỉ số.

## Ghi công

**longvuu** — Đồng Tu. **Hải Quân** — Vạn Kiếp Tu Tiên, API và mod mẫu. **Minhndt3 · Kỹ Sư Claude** — Trợ Lý VKTT 7.12.4, tham khảo cơ chế Auto Buôn Bán. **Thiên Huyên** — Linh Điền Quản Gia 1.1.0, Đa Duyên Đạo Lữ 1.5.2. **ChatGPT** — Tông Môn Mở Rộng 0.7.11. **Kdarknessk** — Trợ lý Vạn Kiếp 8.97.0, ý tưởng Tool gốc **huuhoang1325-beep**. **Mèo Lão Tổ · Group Vạn Kiếp Tu Tiên** — Trợ Lý Mèo 5.6.6. Hai bộ trợ lý được gộp thành Dịch Tiên Bí Thuật trên client, không kèm Hub. Bản cộng đồng; quyền với từng phần thuộc về tác giả tương ứng. Nhánh này không phân phối bộ game, thông tin quản trị hoặc dữ liệu người chơi.
