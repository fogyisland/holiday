/**
 * 法律文案、版权与数据来源说明的**单一真相源**。
 *
 * Footer 与 /about 必须共享同一份文案——任何 drift 都是合规 bug。
 * 因此本文件是 byte-stable 的，调用方请勿拼装或修改字符串，仅在显示层面
 * 拆行/分段。
 *
 * 关于 `DISCLAIMER_PARAGRAPHS[0..1]`：这两条是 Task 19 锁定过的 Footer
 * byte-identical 文案，**不得改写**（Task 25 review REJECTED 那次就是因为改写了
 * 这两句）。[2..5] 是给 /about 单独看的扩展段落。
 */

/**
 * 免责声明段落。每条短句聚焦一个主题；Footer 与 /about 都从这里取。
 *
 * - [0] 黄历/星座文化性质（Footer 用，byte-identical）
 * - [1] 薪酬计算非法律意见（Footer 用，byte-identical）
 * - [2] 节假日以国务院公告为准
 * - [3] 黄历/星座/薪酬计算的"仅供参考 / 不构成法律建议"扩展
 * - [4] 使用后果 + 外部链接免责
 * - [5] 保留最终解释权
 */
export const DISCLAIMER_PARAGRAPHS: readonly string[] = [
  '黄历/星座内容仅供文化参考，不作为决策依据。',
  '薪酬计算遵循《劳动法》第 44 条，不构成法律意见。',
  '法定节假日的具体安排请以国务院公告为准，本网站不另行核实最新调休通知。',
  '本网站提供的黄历、星座等内容仅供参考；薪酬计算结果仅供参考，不构成法律建议。如有争议，请以《劳动法》《劳动合同法》等法律法规及当地政策为准。',
  '本站不对因使用本站内容而产生的任何直接或间接损失承担责任；本站可能包含外部链接，相关内容的准确性与本站无关。',
  '本站保留对以上内容的最终解释权。',
];

/**
 * 版权行。"© {year} 节假日 · All rights reserved"。
 *
 * 不假设许可证——仓库根目录尚无 `LICENSE` 文件，不能断言 MIT。
 * 等到真正选定许可证再调整本函数。
 *
 * 年份由调用方传入（通常来自 `todayInShanghai()`），便于测试断言。
 */
export function COPYRIGHT_LINE(year: number): string {
  return `© ${year} 节假日 · All rights reserved`;
}

/** 数据来源一行话。Footer 与 /about 都引用。 */
export const DATA_SOURCE_LINE: string =
  '数据来源：国务院公告 + lunar-javascript + 自研规则引擎';