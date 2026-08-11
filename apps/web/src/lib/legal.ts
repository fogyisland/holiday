/**
 * 法律文案、版权与数据来源说明的**单一真相源**。
 *
 * Footer 与 /about 必须共享同一份文案——任何 drift 都是合规 bug。
 * 因此本文件是 byte-stable 的，调用方请勿拼装或修改字符串，仅在显示层面
 * 拆行/分段。
 */

/**
 * 免责声明段落。每条短句聚焦一个主题；Footer 与 /about 都从这里取。
 *
 * - 第 1 条：黄历/星座文化性质（"仅供参考"）。
 * - 第 2 条：薪酬计算非法律意见（"不构成法律建议"）。
 * - 第 3 条：节假日以国务院公告为准（"请以国务院公告为准"）。
 * - 第 4 条：使用后果免责。
 * - 第 5 条：外部链接免责。
 * - 第 6 条：保留最终解释权。
 */
export const DISCLAIMER_PARAGRAPHS: readonly string[] = [
  '本网站提供的黄历、星座等内容仅供文化参考，不作为决策依据。',
  '薪酬计算结果仅供参考，不构成法律建议。如有争议，请以《劳动法》《劳动合同法》等法律法规及当地政策为准。',
  '法定节假日的具体安排请以国务院公告为准，本网站不另行核实最新调休通知。',
  '本站不对因使用本站内容而产生的任何直接或间接损失承担责任。',
  '本站可能包含外部链接，相关内容的准确性与本站无关。',
  '本站保留对以上内容的最终解释权。',
];

/**
 * 版权行。"© {year} 节假日 · Released under the MIT License"。
 *
 * 年份由调用方传入（通常来自 `todayInShanghai()`），便于测试断言。
 */
export function COPYRIGHT_LINE(year: number): string {
  return `© ${year} 节假日 · Released under the MIT License`;
}

/** 数据来源一行话。Footer 与 /about 都引用。 */
export const DATA_SOURCE_LINE: string =
  '数据来源：国务院公告 + lunar-javascript + 自研规则引擎';