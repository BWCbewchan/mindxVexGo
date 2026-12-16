// Original slide artwork. All geometry uses a 240 × 120 viewport.
const c = "currentColor",
  y = "#FFBC38",
  n = "#191438",
  m = "#6DE8C2",
  w = "#FFFFFF";
const path = (d: string, fill = c) =>
  '<path d="' + d + '" fill="' + fill + '"/>';
const line = (d: string, stroke = c, width = 6) =>
  '<path d="' +
  d +
  '" fill="none" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '" stroke-linecap="round" stroke-linejoin="round"/>';
const dot = (x: number, b: number, r: number, fill = c) =>
  '<circle cx="' + x + '" cy="' + b + '" r="' + r + '" fill="' + fill + '"/>';
const box = (x: number, b: number, width: number, h: number, r = 8, fill = c) =>
  '<rect x="' +
  x +
  '" y="' +
  b +
  '" width="' +
  width +
  '" height="' +
  h +
  '" rx="' +
  r +
  '" fill="' +
  fill +
  '"/>';
const repeat = (k: number, f: (i: number) => string) =>
  Array.from({ length: k }, (_, i) => f(i)).join("");
const orbit = (k: number, svg: string) =>
  repeat(
    k,
    (i) =>
      '<g transform="rotate(' + (360 * i) / k + ' 120 60)">' + svg + "</g>",
  );
const spark = (x: number, b: number, r: number, fill = y) =>
  path(
    "M" +
      x +
      " " +
      (b - r) +
      "l" +
      r * 0.3 +
      " " +
      r * 0.7 +
      " " +
      r * 0.7 +
      " " +
      r * 0.3 +
      " -" +
      r * 0.7 +
      " " +
      r * 0.3 +
      " -" +
      r * 0.3 +
      " " +
      r * 0.7 +
      " -" +
      r * 0.3 +
      " -" +
      r * 0.7 +
      " -" +
      r * 0.7 +
      " -" +
      r * 0.3 +
      " " +
      r * 0.7 +
      " -" +
      r * 0.3 +
      "Z",
    fill,
  );
const head = line("M193 38L220 60L193 82", c, 9);
const node = (x: number, b: number, a = c) =>
  dot(x, b, 16, a) + dot(x, b, 6, w);
const groups: Record<string, Record<string, string>> = {
  "Mũi tên": {
    "Chỉ sang phải": line("M20 60H216", c, 9) + head,
    "Chỉ sang trái": line("M220 60H20L47 38M20 60L47 82", c, 9),
    "Hai chiều": line("M218 60H20L47 38M20 60L47 82", c, 9) + head,
    "Đường cong":
      line("M20 94Q91 -34 218 60", c, 8) + line("M205 26L219 60L181 64", c, 8),
    "Gấp khúc": line(
      "M18 96H82Q96 96 96 82V48Q96 34 111 34H219L197 13M219 34L197 56",
      c,
      8,
    ),
    "Nét đứt": repeat(6, (i) => box(16 + i * 33, 56, 21, 8, 4)) + head,
    "Tăng trưởng":
      line("M20 96L84 51L133 74L212 21M177 19L212 21L209 55", c, 9) +
      dot(20, 96, 11, y),
    "Vòng lặp": line("M19 76C125 -41 158 113 93 83S159 13 218 62", c, 7) + head,
  },
  "Chú thích": {
    "Bong bóng hội thoại":
      box(12, 8, 216, 82, 24) + path("M40 80L29 113L84 80Z"),
    "Hộp thoại phải": box(12, 8, 216, 82, 14) + path("M144 80L206 113L190 80Z"),
    "Ghi chú gấp góc":
      path("M22 9H218V79L184 112H22Z") + path("M184 112V79H218Z", y),
    "Thẻ đánh dấu": path("M10 18H185L231 60L185 102H10Z") + dot(193, 60, 8, w),
    "Ruy băng":
      path("M6 36H234L215 69L234 102H6L25 69Z", n) + box(32, 16, 176, 70, 3),
    "Khung nét đứt":
      '<rect x="10" y="10" width="220" height="100" rx="14" stroke="currentColor" stroke-width="5" stroke-dasharray="11 8" fill="none"/>',
    "Khung lấy nét": line(
      "M12 40V12H46M194 12H228V40M228 80V108H194M46 108H12V80",
      c,
      7,
    ),
    "Phiếu nhiệm vụ":
      box(10, 12, 220, 96, 13) +
      box(10, 12, 14, 96, 6, y) +
      repeat(5, (i) => dot(211, 28 + i * 16, 4, w)),
  },
  "Sơ đồ": {
    "Quy trình ba bước": repeat(
      3,
      (i) =>
        '<g transform="translate(' +
        i * 76 +
        ' 0)">' +
        path("M5 28H63L83 60L63 92H5L25 60Z", [c, n, y][i]) +
        "</g>",
    ),
    "Dòng thời gian":
      line("M22 60H218", n, 4) +
      repeat(4, (i) => node(30 + i * 60, 60, [c, y, c, m][i])),
    "Phân nhánh":
      line("M120 28V56M36 90V56H204V90M120 56V90", n, 4) +
      node(120, 24) +
      repeat(3, (i) => node(36 + i * 84, 92, [m, y, c][i])),
    "Đầu vào đầu ra":
      line("M26 30L120 60L26 90M120 60H211", n, 4) +
      node(26, 30, m) +
      node(26, 90, y) +
      box(95, 35, 50, 50, 12) +
      node(211, 60),
    "Chu trình":
      line(
        "M88 89A44 44 0 0 1 139 20L124 23M139 20L133 7M152 31A44 44 0 0 1 101 100L116 97M101 100L107 113",
        c,
        6,
      ) + dot(120, 60, 15, y),
    "Biểu đồ tăng": repeat(5, (i) =>
      box(27 + i * 39, 84 - i * 17, 26, 24 + i * 17, 5, [c, c, c, c, y][i]),
    ),
    "So sánh giao nhau":
      '<g opacity=".78">' + dot(92, 60, 52) + dot(148, 60, 52, y) + "</g>",
    "Kim tự tháp":
      path("M120 6L148 39H92Z", y) +
      path("M86 45H154L180 75H60Z") +
      path("M54 81H186L214 112H26Z", n),
  },
  STEM: {
    "Robot trợ giảng":
      line("M120 12V34M54 63H186", n, 12) +
      dot(120, 13, 9, y) +
      box(61, 25, 118, 82, 24) +
      box(73, 39, 94, 52, 18, n) +
      dot(97, 60, 7, m) +
      dot(143, 60, 7, m) +
      line("M110 75Q120 84 130 75", w, 4) +
      spark(197, 28, 12),
    "Bánh răng":
      orbit(8, box(109, 4, 22, 23, 4)) +
      dot(120, 60, 44) +
      dot(120, 60, 25, w) +
      dot(120, 60, 13, y),
    "Vi mạch":
      orbit(
        4,
        repeat(4, (i) => box(92 + i * 17, 5, 6, 26, 2, n)),
      ) +
      box(80, 20, 80, 80, 12) +
      box(96, 36, 48, 48, 8, m) +
      dot(106, 46, 4, n),
    "Cảm biến sóng":
      box(30, 36, 73, 48, 12) +
      dot(83, 60, 15, n) +
      dot(83, 60, 7, m) +
      repeat(3, (i) =>
        line(
          "M" +
            (121 + i * 28) +
            " " +
            (40 - i * 10) +
            "q" +
            (18 + i * 10) +
            " " +
            (20 + i * 10) +
            " 0 " +
            (40 + i * 20),
          c,
          8,
        ),
      ),
    "Bóng đèn ý tưởng":
      dot(120, 46, 38, y) +
      path("M91 68L105 95H135L149 68Z", y) +
      line("M110 88L102 45L120 56L138 45L130 88", n, 4) +
      box(100, 87, 40, 14, 5) +
      box(108, 103, 24, 9, 4, n) +
      line("M58 48H69M171 48H182M68 13L77 22M163 22L172 13"),
    "Khối lệnh lập trình":
      box(48, 11, 144, 98, 14, n) +
      line("M98 38L74 60L98 82M142 38L166 60L142 82", m, 8) +
      line("M129 28L111 92", y, 7) +
      box(41, 6, 24, 13, 3),
    "Nguyên tử":
      orbit(
        3,
        '<ellipse cx="120" cy="60" rx="59" ry="21" stroke="currentColor" stroke-width="4" fill="none"/>',
      ) +
      dot(120, 60, 11, y) +
      dot(61, 60, 7, n) +
      dot(150, 11, 6, m),
    "Tên lửa":
      path("M93 68L65 98L100 94H140L175 98L147 68Z", n) +
      path("M120 4Q82 38 100 92H140Q158 38 120 4Z") +
      dot(120, 49, 16, w) +
      dot(120, 49, 10, m) +
      path("M107 97L120 117L133 97Z", y) +
      spark(66, 28, 12) +
      spark(175, 59, 9),
  },
  "Đánh giá": {
    "Đáp án đúng": dot(120, 60, 52) + line("M93 60L112 79L149 40", w, 11),
    "Chưa đúng": dot(120, 60, 52) + line("M100 40L140 80M140 40L100 80", w, 11),
    "Dấu hỏi":
      dot(120, 60, 52) +
      line("M100 45C100 16 150 20 139 48Q136 55 120 63V70", w, 9) +
      dot(120, 87, 6, w),
    "Ngôi sao": path(
      "M120 5L137 39L175 45L148 72L154 110L120 92L86 110L92 72L65 45L103 39Z",
    ),
    "Cúp chiến thắng":
      line("M91 24H66Q64 62 105 62M149 24H174Q176 62 135 62", c, 8) +
      box(114, 63, 12, 37, 3, n) +
      path("M82 12H158Q157 79 120 79Q83 79 82 12Z", y) +
      spark(120, 40, 19, c) +
      box(88, 94, 64, 17, 5),
    "Huy chương":
      path("M74 5H101L143 65H115ZM139 5H166L125 65H97Z") +
      dot(120, 75, 40, y) +
      dot(120, 75, 29, n) +
      spark(120, 75, 24),
    "Đồng hồ":
      box(107, 4, 26, 14, 4, n) +
      dot(120, 66, 49) +
      dot(120, 66, 38, w) +
      path("M120 66V30A36 36 0 0 1 156 66Z", y) +
      line("M120 37V66L140 79", n, 5),
    "Cờ về đích":
      line("M79 11V110", n, 6) +
      repeat(12, (i) =>
        box(
          82 + (i % 4) * 21,
          11 + Math.floor(i / 4) * 21,
          21,
          21,
          0,
          (i + Math.floor(i / 4)) % 2 ? m : c,
        ),
      ),
  },
  "Năng lượng & điều khiển": {
    "Cối xoay gió":
      path("M114 52L104 116H136L126 52Z", n) +
      orbit(4, path("M120 50Q104 30 116 4L124 4Q134 28 120 50Z")) +
      dot(120, 50, 9, y) +
      line("M150 34q16 -6 30 2M156 50q18 -4 34 4M150 66q16 4 30 -2", m, 5),
    "Quạt điện":
      dot(120, 50, 44, w) +
      line("M120 6A44 44 0 1 1 119.9 6", n, 5) +
      orbit(3, path("M120 50Q98 34 108 14Q128 12 126 46Z")) +
      dot(120, 50, 8, y) +
      box(115, 94, 10, 14, 2, n) +
      box(92, 106, 56, 10, 5, n),
    "Tua-bin gió":
      path("M117 48L111 118H129L123 48Z", w) +
      line("M117 48L111 118H129L123 48Z", n, 3) +
      orbit(3, path("M120 46L116 4Q120 0 124 4Z")) +
      dot(120, 46, 7, y) +
      line("M24 40h40M14 58h56M28 76h34", m, 6),
    "Ngón tay chạm":
      dot(150, 40, 22, y) +
      dot(150, 40, 34, "none") +
      line("M150 6a34 34 0 0 1 0 68", y, 4) +
      path("M96 112V50a9 9 0 0 1 18 0v30l6-2a8 8 0 0 1 10 6l2 28Z") +
      box(80, 108, 56, 10, 4, n),
    "Nút nhấn dừng":
      box(72, 70, 96, 40, 10, n) +
      dot(120, 64, 34, c) +
      dot(120, 58, 26, w) +
      box(104, 50, 32, 16, 4, c),
    "Gió thổi":
      line("M20 40H150q24 0 24 -18t-22 -16", c, 8) +
      line("M10 66H196q24 0 24 18t-22 16", m, 8) +
      line("M34 92H120", y, 8),
  },
  "Trang trí": {
    "Gạch chân tay": line("M10 67Q105 40 230 47Q82 58 33 79", c, 7),
    "Nét cọ": path(
      "M7 42L204 20L184 30L236 29L208 48L231 52L219 72L27 99L44 85L6 87L27 69Z",
    ),
    "Đường sóng": line(
      "M8 60q14 -30 28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0",
      c,
      8,
    ),
    "Lấp lánh":
      spark(105, 63, 52, c) + spark(169, 31, 24) + spark(163, 88, 14, m),
    "Lưới chấm": repeat(40, (i) =>
      dot(22 + 28 * (i % 8), 10 + 25 * Math.floor(i / 8), 5),
    ),
    "Ô caro": repeat(24, (i) =>
      box(
        12 + (i % 8) * 27,
        20 + 27 * Math.floor(i / 8),
        27,
        27,
        0,
        (i + Math.floor(i / 8)) % 2 ? c : y,
      ),
    ),
    "Vệt quỹ đạo":
      line("M21 98C116 -45 167 99 114 75S172 3 219 41", c, 5) +
      spark(217, 42, 16),
    "Vòng nhấn mạnh": line(
      "M190 26C72 -1 -22 68 45 94S249 84 212 44Q195 20 111 37",
      c,
      6,
    ),
  },
};
export const vectors = Object.entries(groups).flatMap(([category, items]) =>
  Object.entries(items).map(([name, body]) => ({ category, name, body })),
);
export function vectorImage(name: string, color: string) {
  const v = vectors.find((a) => a.name === name)!;
  return (
    "data:image/svg+xml;base64," +
    btoa(
      '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" viewBox="0 0 240 120">' +
        v.body.replaceAll(c, color) +
        "</svg>",
    )
  );
}
