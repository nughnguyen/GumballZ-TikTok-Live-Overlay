// Quẻ xăm vui cho mini game "Xin xăm" (06-11-2026, chủ) — người xem bình luận "xin xăm" trong live → rút một quẻ.
// Trò giải trí: toàn quẻ TỐT, lời hài nhẹ chuyện đời thường / livestream, không phán điều xấu, không bói thật.
// loai: hạng quẻ hiện trên thẻ (Đại cát → Tiểu cát). Thêm / sửa quẻ thì giữ câu ngắn (≤ ~70 ký tự) cho vừa thẻ.
'use strict';
const QUE = [
  ['Đại cát', 'Tiền vào như nước, tiền ra nhỏ giọt như vòi hỏng.'],
  ['Đại cát', 'Crush sắp rep tin nhắn, nhớ đừng seen quá lâu.'],
  ['Đại cát', 'Quý nhân xuất hiện ngay trong phòng live này.'],
  ['Đại cát', 'Năm nay lộc lá đầy cành, ví dày như bánh chưng.'],
  ['Đại cát', 'Làm gì cũng thuận, nói gì cũng có người nghe.'],
  ['Đại cát', 'Sắp có tin vui — có thể là lương, có thể là người yêu.'],
  ['Đại cát', 'Phước báu dày dặn, ăn hoài không mập.'],
  ['Đại cát', 'Gặp đâu cũng có người mời ăn, ăn xong không phải rửa bát.'],
  ['Thượng cát', 'Đi đường toàn đèn xanh, xếp hàng toàn được lên trước.'],
  ['Thượng cát', 'Deadline tự lùi, sếp tự vui, lương tự tăng.'],
  ['Thượng cát', 'Người thương đang nghĩ tới bạn — nhắn trước đi nhé.'],
  ['Thượng cát', 'Tháng này ngủ ngon, sáng dậy không cần báo thức.'],
  ['Thượng cát', 'Có lộc bất ngờ: nhặt được tiền trong túi áo cũ.'],
  ['Thượng cát', 'Bạn bè quý mến, đi đâu cũng được chụp ảnh đẹp.'],
  ['Thượng cát', 'Gieo duyên lành hôm nay, gặt niềm vui ngày mai.'],
  ['Thượng cát', 'Mua gì cũng đúng lúc giảm giá.'],
  ['Thượng cát', 'Sức khoẻ dồi dào, leo cầu thang không thở dốc.'],
  ['Thượng cát', 'Việc khó hoá dễ, việc dễ làm xong trước giờ ăn trưa.'],
  ['Trung cát', 'Bớt lướt điện thoại lúc nửa đêm, vận may tự tới.'],
  ['Trung cát', 'Uống đủ nước, cười đủ nhiều — phước tự sinh.'],
  ['Trung cát', 'Thả thêm vài tim cho idol, công đức tăng đều.'],
  ['Trung cát', 'Nóng giận bớt một câu, bình an thêm một ngày.'],
  ['Trung cát', 'Tiền tiết kiệm sắp nhân đôi nếu bớt trà sữa.'],
  ['Trung cát', 'Gặp người cũ thì mỉm cười, đi tiếp là đẹp.'],
  ['Trung cát', 'Kiên nhẫn chút nữa, điều mong chờ đang trên đường tới.'],
  ['Trung cát', 'Ngủ sớm hơn 30 phút, da đẹp hơn 30%.'],
  ['Trung cát', 'Một lời khen hôm nay đổi lấy mười nụ cười ngày mai.'],
  ['Trung cát', 'Dọn phòng đi — đồ thất lạc sẽ hiện ra cùng may mắn.'],
  ['Tiểu cát', 'May mắn nhỏ: lần sau đặt đồ ăn được miễn phí ship.'],
  ['Tiểu cát', 'Hôm nay có người nhớ tới bạn, chỉ là chưa nói ra.'],
  ['Tiểu cát', 'Trời đẹp, lòng nhẹ, ra ngoài đi dạo là có chuyện vui.'],
  ['Tiểu cát', 'Bình an là lộc lớn nhất — bạn đang có rồi đó.'],
  ['Tiểu cát', 'Ở lại live thêm chút nữa, vận may đang tới gần.'],
  ['Tiểu cát', 'Gọi điện cho mẹ một cuộc, phước báu cộng mười.'],
  ['Tiểu cát', 'Việc nhỏ làm kỹ, lộc nhỏ thành to.'],
  ['Tiểu cát', 'Hôm nay ăn món mình thích — vũ trụ cho phép.'],
].map(([loai, cau], i) => ({ so: i + 1, loai, cau }));
/** Rút một quẻ (ngẫu nhiên đều). */
const rutQue = (rand = Math.random) => QUE[Math.floor(rand() * QUE.length) % QUE.length];
module.exports = { QUE, rutQue };
