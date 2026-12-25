// Phép biến hình phối cảnh.

/** Ma trận biến hình vuông đơn vị thành tứ giác p (4 điểm). */
export function maTran(p) {
  const [a, b, c, d] = p;
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
  const m = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / m;
  const h = (dx1 * dy3 - dx3 * dy1) / m;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h];
}

/** Đặt điểm (u, v) trong 0..1 vào tứ giác có ma trận m. */
export function chieu(m, u, v) {
  const z = 1 / (m[6] * u + m[7] * v + 1);
  return { x: (m[0] * u + m[1] * v + m[2]) * z, y: (m[3] * u + m[4] * v + m[5]) * z };
}
