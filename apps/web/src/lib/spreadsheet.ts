/**
 * 表格读取（xlsx / csv），**不依赖任何第三方库**。
 *
 * 为什么不引 SheetJS / exceljs：
 * - 那两个包都要 300KB–1MB，而排班页面并不需要它们的全部功能；
 * - `xlsx`（SheetJS）的 npm 版本已停止维护且有已知原型污染漏洞；
 * - xlsx 本质是"ZIP + XML"，浏览器自带 `DecompressionStream` 与 `DOMParser`，
 *   只读第一张表的场景，自己实现反而更可控。
 *
 * 支持：
 * - `.xlsx`：读第一张工作表，识别共享字符串、内联字符串、数字与布尔值；
 * - `.csv`：UTF-8 与 **GBK** 自动识别（中文 Excel 另存为 CSV 默认是 GBK，
 *   不处理会全是乱码）。
 */

/** 一张表：行 → 单元格文本。 */
export type Sheet = string[][];

/** 从 CSV 文本解析出表格。 */
export function parseCsv(text: string): Sheet {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  // 自动识别分隔符：逗号 / 制表符 / 分号（取首行出现次数最多的那个，优先逗号）。
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = [',', '\t', ';'].map((d) => ({ d, n: firstLine.split(d).length - 1 }));
  const delimiter = counts.reduce((best, cur) => (cur.n > best.n ? cur : best)).d;

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === delimiter) {
      row.push(field);
      field = '';
      continue;
    }
    if (char === '\r') continue;
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }
    field += char;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * 解码文本：先按 UTF-8，遇到替换字符（U+FFFD）再按 GBK 重试。
 *
 * 中文 Excel 另存的 CSV 是 GBK；用 UTF-8 直接解会得到一堆 `�`。
 */
export function decodeText(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('gbk').decode(buffer);
  } catch {
    return utf8;
  }
}

/** 从 xlsx 文件读出第一张工作表。 */
export async function readXlsx(buffer: ArrayBuffer): Promise<Sheet> {
  const files = await readZip(buffer);
  const sharedStrings = files.has('xl/sharedStrings.xml')
    ? parseSharedStrings(decodeUtf8(files.get('xl/sharedStrings.xml')!))
    : [];

  const sheetPath = pickSheetPath(files);
  if (!sheetPath) throw new Error('这个 xlsx 里没有找到工作表');
  const sheetXml = decodeUtf8(files.get(sheetPath)!);
  return parseSheetXml(sheetXml, sharedStrings);
}

/** 按文件名后缀/内容判断，读取表格。 */
export async function readSpreadsheet(file: File): Promise<Sheet> {
  const buffer = await file.arrayBuffer();
  const isXlsx =
    file.name.toLowerCase().endsWith('.xlsx') ||
    file.name.toLowerCase().endsWith('.xlsm') ||
    detectZipSignature(buffer);
  if (isXlsx) return readXlsx(buffer);
  return parseCsv(decodeText(buffer));
}

/* ------------------------------------------------------------------ *
 * ZIP
 * ------------------------------------------------------------------ */

/** 是不是 ZIP（xlsx 就是 ZIP）。 */
function detectZipSignature(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/** 读出 ZIP 里的所有条目（路径 → 内容）。 */
async function readZip(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // 找中央目录结束记录（EOCD）
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 65536; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('不是有效的 xlsx（找不到 ZIP 结尾记录）');

  const entryCount = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);

  const entries = new Map<string, Uint8Array>();
  for (let i = 0; i < entryCount; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decodeUtf8(bytes.subarray(offset + 46, offset + 46 + nameLength));

    // 本地文件头的 extra 长度可能与中央目录不同，必须重新读
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(name, raw);
    } else if (method === 8) {
      entries.set(name, await inflateRaw(raw));
    } else {
      // 其它压缩方法不支持（xlsx 实际只用 0 与 8）
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** 用浏览器自带的 DecompressionStream 解 deflate-raw。 */
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  // 用 Response 而不是 Blob：jsdom 的 Blob 没有 .stream()，Node 的 Response 有。
  const source = new Response(data as BodyInit).body;
  if (!source) throw new Error('解压失败：上游没有内容');
  const stream = source.pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/** 选第一张工作表（按路径排序，取 worksheets 下第一个）。 */
function pickSheetPath(files: Map<string, Uint8Array>): string | null {
  const candidates = [...files.keys()]
    .filter((name) => name.startsWith('xl/worksheets/') && name.endsWith('.xml'))
    .sort();
  return candidates[0] ?? null;
}

/* ------------------------------------------------------------------ *
 * XML
 * ------------------------------------------------------------------ */

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

/** 读共享字符串表（`xl/sharedStrings.xml`）。 */
function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const items = doc.getElementsByTagName('si');
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    // 富文本会有多个 <t>，拼起来
    const texts = item.getElementsByTagName('t');
    let value = '';
    for (let j = 0; j < texts.length; j++) {
      value += texts[j]?.textContent ?? '';
    }
    out.push(value);
  }
  return out;
}

/** 读工作表 XML → 二维数组。 */
function parseSheetXml(xml: string, sharedStrings: string[]): Sheet {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const rowNodes = doc.getElementsByTagName('row');
  const rows: string[][] = [];

  for (let r = 0; r < rowNodes.length; r++) {
    const rowNode = rowNodes[r]!;
    const cells = rowNode.getElementsByTagName('c');
    const values: string[] = [];

    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]!;
      const reference = cell.getAttribute('r') ?? '';
      const columnIndex = columnIndexOf(reference);
      const type = cell.getAttribute('t') ?? 'n';
      let value = '';

      if (type === 's') {
        const index = Number(cell.getElementsByTagName('v')[0]?.textContent ?? '0');
        value = sharedStrings[index] ?? '';
      } else if (type === 'inlineStr') {
        const inline = cell.getElementsByTagName('t');
        for (let i = 0; i < inline.length; i++) value += inline[i]?.textContent ?? '';
      } else {
        value = cell.getElementsByTagName('v')[0]?.textContent ?? '';
      }

      // 单元格可能缺列（稀疏行），补齐
      while (values.length < columnIndex) values.push('');
      values[columnIndex] = value;
    }
    rows.push(values);
  }
  return rows;
}

/** "BC12" → 列序号（0 基）。 */
function columnIndexOf(reference: string): number {
  const letters = reference.replace(/[0-9]/g, '');
  let index = 0;
  for (const char of letters) {
    index = index * 26 + (char.charCodeAt(0) - 64);
  }
  return Math.max(0, index - 1);
}
