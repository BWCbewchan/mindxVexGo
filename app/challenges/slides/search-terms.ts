// Phrase matching also accepts Vietnamese typed without diacritics.
const vocabulary: Record<string, string> = {
  "tua-bin gió":"wind turbine","tuabin gió":"wind turbine","quạt điện":"electric fan","điện gió":"wind farm",
  "robot tự hành": "autonomous robot",
  "xe tự hành": "autonomous vehicle",
  "xe tự lái": "self driving car",
  "xe dò đường": "line following robot",
  "robot dò line": "line following robot",
  "robot dò đường": "line following robot",
  "robot hút bụi": "robot vacuum",
  "robot công nghiệp": "industrial robot",
  "cánh tay robot": "robotic arm",
  "tay máy": "robot arm",
  "tay kẹp": "robot gripper",
  "robot hình người": "humanoid robot",
  "robot thi đấu": "robotics competition",
  "thi đấu robot": "robotics competition",
  "robot thám hiểm": "rover",
  "xe thám hiểm sao hỏa": "mars rover",
  "máy bay không người lái": "drone",
  "máy bay": "airplane",
  "tên lửa": "rocket",
  "tàu vũ trụ": "spacecraft",
  "trạm vũ trụ": "space station",
  "phi hành gia": "astronaut",
  "vệ tinh": "satellite",
  "sao hỏa": "mars",
  "trái đất": "earth",
  "mặt trăng": "moon",
  "hệ mặt trời": "solar system",
  "mặt trời": "sun",
  "vũ trụ": "space",
  "hành tinh": "planet",
  "bánh răng": "gear",
  "bánh xe": "wheel",
  "động cơ điện": "electric motor",
  "động cơ": "motor",
  "truyền động": "drivetrain",
  "hộp số": "gearbox",
  "ròng rọc": "pulley",
  "đòn bẩy": "lever",
  "trục quay": "axle",
  "cảm biến khoảng cách": "distance sensor",
  "cảm biến siêu âm": "ultrasonic sensor",
  "cảm biến màu": "color sensor",
  "cảm biến ánh sáng": "light sensor",
  "cảm biến": "sensor",
  "nam châm điện": "electromagnet",
  "nam châm": "magnet",
  "mạch điện": "electric circuit",
  "bo mạch": "circuit board",
  "pin mặt trời": "solar panel",
  "năng lượng mặt trời": "solar energy",
  "năng lượng gió": "wind energy",
  "tua bin gió": "wind turbine",
  "cối xay gió": "windmill",
  "lập trình": "programming",
  "trí tuệ nhân tạo": "artificial intelligence",
  "máy tính": "computer",
  "học sinh": "students",
  "lớp học": "classroom",
  "thí nghiệm": "experiment",
  "khoa học": "science",
  "công nghệ": "technology",
  "lắp ráp": "assembly",
  "mô hình": "model",
  "hình ảnh": "",
  "hình minh họa": "illustration",
  "cấu tạo": "diagram",
  "hoạt động": "working",
  "nguyên lý": "principle",
  "chướng ngại vật": "obstacle",
  "tránh vật cản": "obstacle avoidance",
  "giao thông": "traffic",
  "đèn giao thông": "traffic light",
  "nhà máy": "factory",
  "thành phố thông minh": "smart city",
  "cần cẩu": "crane",
  "ô tô": "car",
  "xe đạp": "bicycle",
  "xe tăng": "tank",
  "tàu hỏa": "train",
  "máy in 3d": "3d printer",
};
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim()
    .replace(/\s+/g, " ");
const phrases = new Map(
  Object.entries(vocabulary).map(([k, v]) => [normalize(k), v]),
);
export function searchTerms(raw: string) {
  const words = normalize(raw).split(" "),
    out: string[] = [];
  let translated = false;
  for (let i = 0; i < words.length;) {
    let end = Math.min(i + 6, words.length);
    while (end > i && !phrases.has(words.slice(i, end).join(" "))) end--;
    if (end === i) {
      out.push(words[i++]);
      continue;
    }
    translated = true;
    out.push(phrases.get(words.slice(i, end).join(" "))!);
    i = end;
  }
  return translated ? out.join(" ").trim() || raw : raw;
}
