import type { Item } from "./deck";
const purple = "#500CBC",
  red = "#E31F26",
  gold = "#FFBC38",
  ink = "#201641",
  white = "#FFFFFF",
  mint = "#B5F5DB",
  lilac = "#EFE8FF";
const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  circle = false,
): Item => ({ x, y, w, h, fill, circle });
const text = (
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  size = 28,
  color = ink,
  align = "left",
  bold = true,
): Item => ({ x, y, w, h, text, size, color, align, bold, middle: true });
const center = (
  x: number,
  y: number,
  w: number,
  h: number,
  s: string,
  size = 28,
  color = ink,
) => text(x, y, w, h, s, size, color, "center");
export const blocks: { name: string; category: string; items: Item[] }[] = [];
function build(category: string, name: string, ...items: Item[]) {
  blocks.push({
    name,
    category,
    items: items.map((i) => ({ ...i, x: i.x + 340, y: i.y + 210 })),
  });
}
// Countdown timers first: teachers look for them at the top of the Slide tab.
for (const [name, seconds] of [["Đếm ngược 1 phút", 60], ["Đếm ngược 5 phút", 300], ["Đếm ngược 10 phút", 600], ["Đếm ngược 25 phút", 1500], ["Đếm ngược 1 giờ", 3600]] as const)
  build("Đồng hồ đếm ngược", name, { x: 0, y: 0, w: 600, h: 300, round: true, countdown: { name: "Hoạt động", seconds, sound: "bell" } });
const titles = [
  "Khởi động",
  "Khám phá",
  "Thực hành",
  "Thử thách",
  "Tổng kết",
  "Dự án cuối khóa",
];
titles.forEach((s, j) => {
  const c = [purple, red, ink][j % 3],
    a = [gold, mint, lilac][j % 3];
  build(
    "Tiêu đề",
    s,
    ...(j % 3 === 0
      ? [
          box(0, 50, 600, 200, c),
          box(0, 50, 12, 200, a),
          text(34, 74, 420, 40, "ROBOTICS   /   0" + (j + 1), 23, a),
          text(34, 115, 510, 95, s, 58, white),
          box(505, 50, 95, 95, a),
          box(505, 145, 95, 95, a, true),
        ]
      : j % 3 === 1
        ? [
            box(0, 65, 600, 170, white),
            box(15, 79, 140, 140, c, true),
            center(15, 79, 140, 140, "0" + (j + 1), 65, white),
            text(177, 85, 420, 110, s, 51, c),
            box(180, 200, 390, 9, ink),
          ]
        : [
            box(0, 40, 600, 220, lilac),
            box(18, 58, 175, 54, c),
            center(18, 58, 175, 54, "PHẦN 0" + (j + 1), 24, white),
            text(20, 125, 570, 100, s, 56, purple),
            box(510, 40, 90, 90, gold, true),
          ]),
  );
});
[
  "Mục tiêu",
  "Ghi nhớ",
  "Mẹo nhỏ",
  "Lưu ý",
  "Câu hỏi",
  "Nhiệm vụ",
  "Thảo luận",
  "Gợi ý",
].forEach((s, j) => {
  const c = [purple, ink, "#00674F", red][j % 4],
    a = [lilac, "#FFF1CB", mint, "#FFE4E7"][j % 4];
  build(
    "Thẻ nội dung",
    s,
    box(0, 14, 600, 272, a),
    ...(j % 2
      ? [
          box(0, 14, 600, 90, c),
          text(28, 20, 510, 75, s, 43, white),
          text(
            28,
            120,
            540,
            132,
            "Viết nội dung của bạn tại đây",
            29,
            ink,
            "left",
            false,
          ),
        ]
      : [
          box(24, 42, 80, 80, c, true),
          center(
            24,
            42,
            80,
            80,
            ["01", "!", "+", "!", "?", "→", "…", "?"][j],
            42,
            white,
          ),
          text(125, 40, 450, 80, s, 45, c),
          text(
            28,
            137,
            530,
            105,
            "Viết nội dung của bạn tại đây",
            30,
            ink,
            "left",
            false,
          ),
        ]),
  );
});
[
  ["Lắp ráp", "Lập trình", "Kiểm tra"],
  ["Đầu vào", "Xử lý", "Đầu ra"],
  ["Ý tưởng", "Thiết kế", "Cải tiến"],
  ["Dự đoán", "Thử nghiệm", "Kết quả"],
].forEach((steps, j) => {
  build(
    "Sơ đồ",
    steps.join(" → "),
    box(70, 106, 445, 9, ink),
    ...steps.flatMap((s, k) => [
      box(42 + k * 200, 51, 116, 116, [purple, red, ink][k], j % 2 === 0),
      center(42 + k * 200, 51, 116, 116, "0" + (k + 1), 46, white),
      center(k * 200, 180, 200, 75, s, 27),
    ]),
  );
});
[
  ["Nên làm", "Tránh làm"],
  ["Trước", "Sau"],
  ["Phần cứng", "Phần mềm"],
  ["Vấn đề", "Giải pháp"],
].forEach(([a, b], j) =>
  build(
    "So sánh",
    a + " / " + b,
    ...[a, b].flatMap((s, k) => [
      box(k * 308, 10, 292, 280, k ? lilac : "#E3FAF1"),
      box(k * 308, 10, 292, 80, k ? (j === 0 ? red : purple) : "#007660"),
      center(k * 308, 10, 292, 80, s, 32, white),
      center(k * 308, 110, 292, 130, "Nội dung " + (k + 1), 26),
    ]),
  ),
);
["Câu hỏi nhanh", "Đúng hay sai?", "Bình chọn", "Tự đánh giá"].forEach(
  (s, j) => {
    const options = [
      ["A", "B", "C", "D"],
      ["Đúng", "Sai"],
      ["Đội 1", "Đội 2", "Đội 3"],
      ["Đã hiểu", "Cần hỗ trợ"],
    ][j];
    const w = 600 / options.length;
    build(
      "Tương tác",
      s,
      box(0, 10, 600, 280, ink),
      center(0, 34, 600, 92, s, 45, white),
      ...options.flatMap((o, k) => [
        box(k * w + 10, 155, w - 20, 95, [mint, gold, lilac, "#FFADBF"][k]),
        center(k * w + 10, 155, w - 20, 95, o, 32),
      ]),
    );
  },
);
["Thời gian", "Tiến độ", "Điểm số", "Mục tiêu"].forEach((s, j) =>
  build(
    "Số liệu",
    s,
    box(0, 20, 600, 260, [ink, purple, red, ink][j]),
    text(25, 44, 400, 58, s, 34, white),
    text(
      25,
      100,
      540,
      100,
      ["05 phút", "75%", "90 / 100", "3 nhiệm vụ"][j],
      70,
      white,
    ),
    box(25, 228, 550, 16, "#FFFFFF"),
    box(25, 228, [275, 412, 495, 165][j], 16, gold),
  ),
);
build(
  "Số liệu",
  "Biểu đồ cột",
  box(0, 0, 600, 300, lilac),
  ...[100, 155, 120, 210].flatMap((h, j) => [
    box(40 + 140 * j, 240 - h, 95, h, [purple, red, ink, "#FF860D"][j]),
    center(35 + 140 * j, 242, 105, 52, "Đội " + (j + 1), 22),
  ]),
);
["Sản phẩm", "Quan sát", "Minh họa"].forEach((s, j) =>
  build(
    "Khung ảnh",
    s,
    box(0, 0, 600, 300, [purple, ink, red][j]),
    { ...box(12, 12, 576, 216, "#E6E8F1"), slot: true },
    center(0, 228, 600, 72, s, 32, white),
  ),
);
["Bước 01", "Thử ngay", "Bonus", "STEM", "Góc sáng tạo", "Teamwork"].forEach(
  (s, j) =>
    build(
      "Nhãn",
      s,
      box(75, 95, 450, 130, ink),
      box(65, 85, 450, 130, [gold, mint, lilac][j % 3]),
      center(65, 85, 450, 130, s, 54),
    ),
);
for (const [j, name] of [
  "Thẻ đáp án",
  "Đếm ngược",
  "Thẻ đội",
  "Hoàn thành",
].entries())
  build(
    "Huy hiệu",
    name,
    box(170, 20, 260, 260, [gold, mint, lilac, gold][j], true),
    box(188, 38, 224, 224, [ink, purple, red, purple][j], true),
    center(190, 40, 220, 220, ["A", "03", "Đội 1", "100%"][j], 64, white),
  );
export const categories = Array.from(new Set(blocks.map((b) => b.category)));
