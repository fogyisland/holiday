/**
 * 法定节假日规则引擎的**转发层**。
 *
 * 实现已迁到 `@holiday/shared/holiday-rules`：API 的「假日刷新」也要用同一套
 * 规则（法定节假日判定、公告叠加），两边必须同源。
 *
 * 这里只做转发，不含任何逻辑。
 */
export { generateDaysForYear, applyOfficialOverrides, generateStatutoryHolidays } from '@holiday/shared/holiday-rules';
