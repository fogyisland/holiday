/**
 * 生成一个 16×16 的 favicon.ico（品牌红底 + 白色日历横杠）。
 *
 * 为什么不用现成的 PNG：浏览器在没有 `<link rel="icon">` 时会自己去要
 * /favicon.ico，拿到 404 会在控制台刷一条红字。Next 的 app/icon.png 会生成
 * link 标签，但 Safari 等浏览器仍会补请求 /favicon.ico —— 所以直接放一个
 * 真的 .ico 在 app/ 下，Next 会把它注册成 /favicon.ico。
 *
 * ICO 里嵌的是 BMP（BITMAPINFOHEADER + 像素 + AND 掩码），不依赖任何库。
 */
const { writeFileSync } = require('node:fs');

const SIZE = 16;
const BRAND = [0x26, 0x26, 0xdc]; // #dc2626（RGB）
const WHITE = [0xff, 0xff, 0xff];

/** 生成 16×16 的像素数据（BGRA，自下而上）。 */
function pixels() {
  const data = Buffer.alloc(SIZE * SIZE * 4);
  const set = (x, y, [r, g, b], alpha = 255) => {
    // ICO 的位图自下而上存储
    const row = SIZE - 1 - y;
    const offset = (row * SIZE + x) * 4;
    data[offset] = b;
    data[offset + 1] = g;
    data[offset + 2] = r;
    data[offset + 3] = alpha;
  };
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // 圆角：四角挖空
      const corner =
        (x < 2 && y < 2) ||
        (x > SIZE - 3 && y < 2) ||
        (x < 2 && y > SIZE - 3) ||
        (x > SIZE - 3 && y > SIZE - 3);
      if (corner) {
        set(x, y, [0, 0, 0], 0);
        continue;
      }
      set(x, y, BRAND);
    }
  }
  // 顶部白色横杠（"日历"的圈头）
  for (let x = 3; x <= SIZE - 4; x++) {
    for (let y = 3; y <= 4; y++) {
      set(x, y, WHITE);
    }
  }
  // 底部的白色格子，暗示日历格
  for (let x = 4; x <= SIZE - 5; x++) {
    for (let y = 8; y <= 11; y++) {
      if ((x === 8 || x === 9) && y === 10) continue;
      set(x, y, WHITE);
    }
  }
  return data;
}

const image = pixels();

const header = Buffer.alloc(40);
header.writeUInt32LE(40, 0); // biSize
header.writeInt32LE(SIZE, 4); // biWidth
header.writeInt32LE(SIZE * 2, 8); // biHeight（位图高度含 AND 掩码，翻倍）
header.writeUInt16LE(1, 12); // biPlanes
header.writeUInt16LE(32, 14); // biBitCount
header.writeUInt32LE(0, 16); // biCompression
header.writeUInt32LE(image.length, 20); // biSizeImage

// AND 掩码：全 0 = 不透明（透明度已经在像素的 alpha 通道里）
const mask = Buffer.alloc(SIZE * 4);

const dib = Buffer.concat([header, image, mask]);

const icondir = Buffer.alloc(6);
icondir.writeUInt16LE(0, 0); // reserved
icondir.writeUInt16LE(1, 2); // type = icon
icondir.writeUInt16LE(1, 4); // count

const entry = Buffer.alloc(16);
entry.writeUInt8(SIZE, 0); // width
entry.writeUInt8(SIZE, 1); // height
entry.writeUInt8(0, 2); // palette
entry.writeUInt8(0, 3); // reserved
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bit count
entry.writeUInt32LE(dib.length, 8); // bytes in res
entry.writeUInt32LE(22, 12); // image offset

const ico = Buffer.concat([icondir, entry, dib]);
writeFileSync(process.argv[2] ?? 'favicon.ico', ico);
console.log('favicon.ico written:', ico.length, 'bytes');
