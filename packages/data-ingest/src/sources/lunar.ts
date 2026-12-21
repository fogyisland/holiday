/**
 * 农历工具的**转发层**。
 *
 * 实现已迁到 `@holiday/shared/lunar`——因为 API 的万年历也要用同一套换算，
 * 而 `packages/data-ingest` 是带 IO 的 CLI 包，API 不该依赖它。
 *
 * 这个文件保留是为了不破坏 data-ingest 内部与测试的既有 import 路径；
 * 它只做转发，不含任何逻辑。
 */
export {
  lunarToSolar,
  lastDayOfLunarMonth,
  getChuxiDateForSolarYear,
  getLunarYear,
  getLunarMonthDay,
  getGanzhiDay,
} from '@holiday/shared/lunar';
