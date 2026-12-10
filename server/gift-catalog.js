// Builds the gift catalogue from TikTok's own /webcast/gift/list response,
// which the LIVE page fetches for itself while we are sniffing the room. That
// endpoint is undocumented and its field names have moved between versions, so
// every value is looked up through a list of candidates rather than one path —
// a shape change should cost a missing image, not an empty catalogue.
function firstOf(obj, keys) {
  for (const key of keys) {
    const value = obj?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return null;
}

// TikTok images come as { url_list: [...] } (or urlList), best quality first.
function pickImage(gift) {
  for (const key of ["image", "icon", "gift_image", "giftImage"]) {
    const image = gift?.[key];
    if (!image) continue;
    const list = image.url_list || image.urlList;
    if (Array.isArray(list) && list.length) return list[0];
    if (typeof image === "string") return image;
  }
  return null;
}

// The array itself has lived at three different depths across versions.
function findGiftArray(body) {
  const candidates = [
    body?.data?.gifts,
    body?.gifts,
    body?.data?.gift_list,
    body?.data?.giftList,
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length) return list;
  }
  // Paged shape: data.pages[].gifts
  const pages = body?.data?.pages;
  if (Array.isArray(pages)) {
    const merged = pages.flatMap((page) => page?.gifts || []);
    if (merged.length) return merged;
  }
  return [];
}

function extractGifts(body) {
  const rows = [];
  for (const gift of findGiftArray(body)) {
    const id = firstOf(gift, ["id", "gift_id", "giftId"]);
    const name = firstOf(gift, ["name", "gift_name", "giftName"]);
    if (id == null || !name) continue;
    const diamonds = firstOf(gift, ["diamond_count", "diamondCount", "coins", "gift_price"]);
    rows.push({
      id: String(id),
      name: String(name),
      diamond_count: Number.isFinite(Number(diamonds)) ? Number(diamonds) : null,
      image_url: pickImage(gift),
    });
  }
  return rows;
}

// Quà "nối chuỗi" (TikTok gọi là streakable, type 1 — hoa hồng, TikTok...):
// tặng liền tay thì TikTok bắn một tin cho MỖI lần bấm, và repeatCount trong
// tin là con số CỘNG DỒN của cả chuỗi (1, 2, 3...), rồi thêm một tin chót có
// repeatEnd mang tổng cuối. Chỉ tin chót mới được đếm.
//
// Nhận vào một món quà ở bất kỳ dạng nào app gặp: đối tượng `gift` trong khung
// tin (protobuf v3), `giftDetails` kiểu cũ, hay một phần tử của /webcast/gift/list.
// Trả về true / false, hoặc null khi không đủ thông tin để biết.
function noiChuoi(gift) {
  // combo=true là TikTok tự nói món này bấm liên tục được, tức là nó đi theo
  // chuỗi (tin mở, tin chót) — xét TRƯỚC type: quà mùa vụ mới ra không chắc
  // mang type 1 như hoa hồng. combo=false thì không tin, vì đó cũng chính là
  // giá trị mặc định của protobuf khi trường vắng mặt.
  if (firstOf(gift, ["combo"]) === true) return true;
  const type = Number(firstOf(gift, ["type", "giftType", "gift_type"]));
  if (type > 0) return type === 1;
  return null;
}

module.exports = { extractGifts, pickImage, findGiftArray, noiChuoi };
