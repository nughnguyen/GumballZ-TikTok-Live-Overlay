// Bộ lọc từ xấu (06-11-2026) — chép từ web (Ma nguon web/src/lib/donate/loc-tu.ts), dùng cho chữ người xem gõ trong live
// hiện lên lớp phủ Chùa (điều ước thả đèn hoa đăng). Che thành "***", không chặn. Sửa danh sách thì sửa cả hai nơi.
// Tiếng Việt bỏ dấu dễ trùng từ lành nên có hai danh sách: CO_DAU so trên chữ còn dấu, KHONG_DAU so trên chữ đã bỏ dấu.
// Bắt kiểu lách: viết hoa, số thay chữ (d1t, l0n), kéo dài chữ (đụụụ), tách từng chữ (đ ị t, d.i.t), dính liền (ditme).
'use strict';
const CO_DAU = [
  'lồn', 'buồi', 'cặc', 'địt', 'đụ', 'đĩ', 'đéo', 'đếch', 'cứt', 'ngu', 'đần',
  'óc chó', 'óc lợn', 'đồ chó', 'thằng chó', 'con chó', 'chó đẻ', 'chó má', 'mẹ mày', 'bố mày', 'con đĩ',
  'mất dạy', 'súc vật', 'khốn nạn', 'thằng ngu', 'con ngu', 'đồ ngu', 'não chó',
];
const KHONG_DAU = [
  'dit', 'ditme', 'ditmemay', 'dcm', 'dkm', 'dmm', 'dm', 'dmcs', 'dmvl', 'dume', 'duma', 'vcl', 'vkl', 'vl', 'vcc', 'clm', 'cmm',
  'loz', 'lozz', 'cak', 'occho', 'fuck', 'fck', 'fuk', 'shit', 'bitch', 'dick', 'pussy', 'cunt', 'wtf', 'motherfucker',
  'dit me', 'du ma', 'suc vat', 'khon nan', 'oc cho',
];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const TOKEN = /[\p{L}\p{N}@$!]+/gu;
const coDau = w => w.toLocaleLowerCase('vi').replace(/[013457@$!]/g, c => LEET[c]).replace(/(.)\1{2,}/gu, '$1');
const khongDau = w => coDau(w).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
const rules = (words, bare) => words.map(w => ({ parts: w.split(/\s+/).filter(Boolean).map(bare ? khongDau : coDau), bare })).filter(r => r.parts.length);
const BUILT_IN = [...rules(CO_DAU, false), ...rules(KHONG_DAU, true)];

function locTu(text) {
  if (!text) return text;
  const raw = [...text.matchAll(TOKEN)].map(m => ({ start: m.index, end: m.index + m[0].length, acc: coDau(m[0]), bare: khongDau(m[0]) }));
  const tokens = [];
  for (let i = 0; i < raw.length;) {
    let j = i;
    while (j < raw.length && Array.from(raw[j].acc).length === 1) j++;
    if (j - i >= 2) { tokens.push({ start: raw[i].start, end: raw[j - 1].end, acc: raw.slice(i, j).map(t => t.acc).join(''), bare: raw.slice(i, j).map(t => t.bare).join('') }); i = j; }
    else { tokens.push(raw[i]); i++; }
  }
  const spans = [];
  for (let i = 0; i < tokens.length;) {
    const hit = BUILT_IN.filter(r => r.parts.every((part, k) => tokens[i + k] && (r.bare ? tokens[i + k].bare : tokens[i + k].acc) === part)).sort((a, b) => b.parts.length - a.parts.length)[0];
    if (hit) { spans.push([tokens[i].start, tokens[i + hit.parts.length - 1].end]); i += hit.parts.length; } else i++;
  }
  if (!spans.length) return text;
  let out = '', last = 0;
  for (const [start, end] of spans) { out += text.slice(last, start) + '***'; last = end; }
  return out + text.slice(last);
}
module.exports = { locTu };
