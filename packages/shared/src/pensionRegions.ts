import type { PensionBase } from './types.js';

/**
 * 全国 31 个省/自治区/直辖市 2025 年基本养老金计发基数参考表。
 *
 * - 数据整理自各省人社厅/统计局公开公报（部分省份存在地市或行业分档，已在 `note` 中标注）。
 * - 实际待遇核算以当地社保经办机构当年正式公布数值为准；管理员可在后台直接更新或按公告原文导入。
 */
export const PENSION_REGION_SEEDS: ReadonlyArray<Omit<PensionBase, 'updatedAt'>> = [
  { regionCode: '110000', regionName: '北京市', year: 2025, wageBase: 12049, transitionCoeff: 0.01, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '120000', regionName: '天津市', year: 2025, wageBase: 9417, transitionCoeff: 0.01, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '130000', regionName: '河北省', year: 2025, wageBase: 7410, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '140000', regionName: '山西省', year: 2025, wageBase: 7253, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '150000', regionName: '内蒙古自治区', year: 2025, wageBase: 8179, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '210000', regionName: '辽宁省', year: 2025, wageBase: 7346, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: '省内分档：沈阳约 8,390、大连约 8,956' },
  { regionCode: '220000', regionName: '吉林省', year: 2025, wageBase: 7322, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: '省内分档：长春约 7,978' },
  { regionCode: '230000', regionName: '黑龙江省', year: 2025, wageBase: 7570, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '310000', regionName: '上海市', year: 2025, wageBase: 12434, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: '全国最高参考值' },
  { regionCode: '320000', regionName: '江苏省', year: 2025, wageBase: 8917, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '330000', regionName: '浙江省', year: 2025, wageBase: 8433, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '340000', regionName: '安徽省', year: 2025, wageBase: 7999, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '350000', regionName: '福建省', year: 2025, wageBase: 7932, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '360000', regionName: '江西省', year: 2025, wageBase: 7054, transitionCoeff: 0.011, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '370000', regionName: '山东省', year: 2025, wageBase: 7831, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: '菏泽等部分地市独立标准约 7,506' },
  { regionCode: '410000', regionName: '河南省', year: 2025, wageBase: 6738, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '420000', regionName: '湖北省', year: 2025, wageBase: 7424, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: '省内分档：武汉约 9,112、襄阳约 7,325' },
  { regionCode: '430000', regionName: '湖南省', year: 2025, wageBase: 7694, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '440000', regionName: '广东省', year: 2025, wageBase: 9493, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: '深圳等部分地市有独立口径' },
  { regionCode: '450000', regionName: '广西壮族自治区', year: 2025, wageBase: 6983, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '460000', regionName: '海南省', year: 2025, wageBase: 8188, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '500000', regionName: '重庆市', year: 2025, wageBase: 8240, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '510000', regionName: '四川省', year: 2025, wageBase: 8460, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '520000', regionName: '贵州省', year: 2025, wageBase: 7325, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '530000', regionName: '云南省', year: 2025, wageBase: 8265, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '540000', regionName: '西藏自治区', year: 2025, wageBase: 11777, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '610000', regionName: '陕西省', year: 2025, wageBase: 7881, transitionCoeff: 0.014, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '620000', regionName: '甘肃省', year: 2025, wageBase: 7746, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '630000', regionName: '青海省', year: 2025, wageBase: 9056, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '640000', regionName: '宁夏回族自治区', year: 2025, wageBase: 8366, transitionCoeff: 0.012, source: 'reference', sourceUrl: null, note: null },
  { regionCode: '650000', regionName: '新疆维吾尔自治区', year: 2025, wageBase: 8448, transitionCoeff: 0.013, source: 'reference', sourceUrl: null, note: '兵团口径略有差异' },
];

/**
 * 从人社/统计公告正文中提取月度计发基数或社平工资金额（元/月）。
 */
export function extractWageBaseFromText(text: string): number | null {
  const normalized = text.replace(/[,，\s]+/g, ' ');
  const patterns = [
    /(?:计发基数|月平均工资|平均工资)[^0-9]{0,20}(\d{4,6}(?:\.\d{1,2})?)\s*元/,
    /(\d{4,6}(?:\.\d{1,2})?)\s*元\s*\/\s*月/,
  ];
  for (const re of patterns) {
    const match = re.exec(normalized);
    if (match?.[1]) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value >= 2000 && value <= 50000) {
        return Math.round(value * 100) / 100;
      }
    }
  }
  return null;
}
