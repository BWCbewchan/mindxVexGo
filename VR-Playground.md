# VR Playground trong RoboCode

Vào **Simulator → Sân chơi & nhiệm vụ → VR Playground**. Chọn sân rồi nhấn **Vào sân chơi**. Dừng chương trình đang chạy trước khi đổi sân. Đơn vị khối di chuyển là mm. Các sân bên dưới dùng mặt sân 2.000 × 2.000 mm và bố cục MindX.

| Sân | Cách hoàn thành |
| --- | --- |
| Mê cung đĩa | Nhận diện 5 đĩa theo thứ tự. Xanh lá rẽ phải, xanh dương rẽ trái. Lùi một chút trước khi rẽ. Dừng ở đĩa đỏ. |
| Di chuyển đĩa, Vận chuyển đĩa | Hút bằng boost, thả bằng drop. Đưa 9 đĩa vào ô cùng màu. Dùng Super Code Base 2.0. |
| Mê cung tường, Cửa đổi hướng | Đi vòng tường đến đích xanh. Cửa đổi hướng đảo trái và phải khi đặt lại. |
| Theo vạch đen | Đi qua 2 góc rồi đến đích. Hệ thống chấm theo các mốc, không bắt buộc sử dụng khối cảm biến. |
| Giải phóng quảng trường, Tháp đổi vị trí | Đẩy cả 3 khối ra khỏi vị trí ban đầu tối thiểu 160 mm. Các khối trượt trên mặt sân. Tháp đổi vị trí đảo cách bố trí khi đặt lại. |
| Lưới tọa độ, Ô số | Mỗi ô 200 mm. Lần lượt đi qua 3 mốc. Ô số đánh dấu 21, 24, 54. |
| Bút vẽ tự do | Xe tự để lại nét vẽ. Đi ít nhất 1 m và trở về tâm, sai lệch dưới 40 mm. |
| Vẽ theo mẫu | Đi theo 4 góc hình vuông cạnh 800 mm, bắt đầu bằng đi thẳng. Chấm theo góc, không kiểm tra toàn bộ nét. |
| Thi đấu · Kho hàng | Hút 2 kiện và thả cách nhau ít nhất 100 mm trong vùng xanh. |
| Thi đấu · Đường đua | Đi qua lần lượt 3 cổng rồi đến đích. |

## Thay xe

Vào sân trước, sau đó chọn **Robot → Mở JSON của tôi…**. Chọn tệp Assembly VEX GO có 2 Motor, 2 Gray Wheel làm bánh dẫn động, trục bánh song song X và đầu xe hướng −Z. Dùng xe có nam châm hướng xuống cho bài vận chuyển. Xe tự lắp dùng cấu hình lệnh của sân. Thiết bị và hình học thay đổi có thể khiến quãng đường mẫu không còn phù hợp. Tệp nằm trên máy, cần chọn lại sau khi tải lại trang.

MindX VR là mẫu riêng. Bố cục và phép thử phục vụ luyện tập, không xác nhận tương đương robot của hãng hay dùng làm luật thi đấu chính thức. Kết quả hiện trong phiên chơi. Máy chủ có thể chưa hỗ trợ phần thưởng.

## Kiểm tra

Chạy ứng dụng rồi gọi node scripts/test-disc-fields.mjs với một tên sân sau đây làm đối số. Đặt BLOCKY_URL nếu cổng khác 3100.

maze, sort, port, wall, gates, line, castle, shuffle, grid, numbers, art, shape, cargo, slalom.

Các bài kiểm tra dùng Blockly, tăng số lần cập nhật vật lý mỗi khung hình, không gán điểm hoặc di chuyển robot trực tiếp. Các lộ trình thử dùng khoảng cách cố định cho lần vào sân đầu tiên.
