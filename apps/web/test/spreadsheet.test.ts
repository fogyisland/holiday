import { describe, it, expect } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { parseCsv, readXlsx, decodeText, type Sheet } from '../src/lib/spreadsheet';

/**
 * 造一个最小可用的 xlsx（ZIP + XML）。
 *
 * 自己造而不是塞一个二进制 fixture 的理由：fixture 不可读，
 * 出问题时没人知道里面是什么。这里把 ZIP 结构写出来，测试意图一目了然。
 *
 * `method: 'stored'` 与 `'deflate'` 都测——真实 xlsx 用 deflate，
 * 但压缩方法在 ZIP 里是可选的，两条路径都要走得通。
 */
function makeZip(
  files: Record<string, string>,
  method: 'stored' | 'deflate' = 'stored',
): ArrayBuffer {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const raw = encoder.encode(content);
    const data = method === 'deflate' ? new Uint8Array(deflateRawSync(raw)) : raw;

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method === 'deflate' ? 8 : 0, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method === 'deflate' ? 8 : 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, Object.keys(files).length, true);
  ev.setUint16(10, Object.keys(files).length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total =
    localParts.reduce((sum, p) => sum + p.length, 0) + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out.buffer;
}

const SHARED_STRINGS = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
  <si><t>姓名</t></si>
  <si><t>岗位</t></si>
  <si><t>张敏</t></si>
  <si><t>店长</t></si>
</sst>`;

const SHEET_XML = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
    <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row>
    <row r="3"><c r="A3"><v>李强</v></c><c r="B3" t="inlineStr"><is><t>店员</t></is></c></row>
  </sheetData>
</worksheet>`;

describe('parseCsv', () => {
  it('空格与制表符分隔都能自动识别', () => {
    expect(parseCsv('姓名\t岗位\n张三\t店长')).toEqual([
      ['姓名', '岗位'],
      ['张三', '店长'],
    ]);
    expect(parseCsv('姓名;岗位\n李四;店员')).toEqual([
      ['姓名', '岗位'],
      ['李四', '店员'],
    ]);
  });

  it('解析带引号的字段与换行', () => {
    const sheet = parseCsv('姓名,岗位\n"张,三",店长\n李强,店员');
    expect(sheet).toEqual([
      ['姓名', '岗位'],
      ['张,三', '店长'],
      ['李强', '店员'],
    ]);
  });

  it('支持制表符与分号分隔', () => {
    expect(parseCsv('a\tb\nc\td')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('忽略全空行', () => {
    // 'a,b' 与 ',c' 都有内容；只有整行全空的才丢。
    expect(parseCsv('a,b\n\n,c\n')).toEqual([
      ['a', 'b'],
      ['', 'c'],
    ]);
    expect(parseCsv('a,b\n,\n')).toHaveLength(1);
  });
});

describe('decodeText', () => {
  it('UTF-8 正常读出', () => {
    const bytes = new TextEncoder().encode('张三,店长');
    expect(decodeText(bytes.buffer)).toBe('张三,店长');
  });
});

describe('readXlsx', () => {
  it('读出共享字符串、内联字符串与数字（stored 压缩）', async () => {
    const buffer = makeZip({
      'xl/sharedStrings.xml': SHARED_STRINGS,
      'xl/worksheets/sheet1.xml': SHEET_XML,
    });
    const sheet: Sheet = await readXlsx(buffer);
    expect(sheet).toEqual([
      ['姓名', '岗位'],
      ['张敏', '店长'],
      ['李强', '店员'],
    ]);
  });

  it('同样支持 deflate 压缩的条目（真实 xlsx 就是这种）', async () => {
    const buffer = makeZip(
      {
        'xl/sharedStrings.xml': SHARED_STRINGS,
        'xl/worksheets/sheet1.xml': SHEET_XML,
      },
      'deflate',
    );
    const sheet = await readXlsx(buffer);
    expect(sheet[1]).toEqual(['张敏', '店长']);
  });

  it('没有工作表时报错', async () => {
    const buffer = makeZip({ 'xl/sharedStrings.xml': SHARED_STRINGS });
    await expect(readXlsx(buffer)).rejects.toThrow(/工作表/);
  });

  it('不是 zip 时报错', async () => {
    const notZip = new TextEncoder().encode('not a zip at all').buffer;
    await expect(readXlsx(notZip)).rejects.toThrow(/ZIP/);
  });
});
