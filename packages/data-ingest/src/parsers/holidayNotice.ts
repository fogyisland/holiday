/**
 * 公告解析的**转发层**。
 *
 * 实现已迁到 `@holiday/shared/notice`——API 的「假日刷新」也要用同一套解析，
 * 两边各写一份，迟早会在某个格式变化上给出不同的答案。
 *
 * 这里只做转发，不含任何逻辑。
 */
export {
  parseNoticeText,
  parseNoticeHtml,
  htmlToText,
  type ParsedHoliday,
  type ParsedNotice,
} from '@holiday/shared/notice';
