/**
 * 黄历生成器（兼容转发层）。
 *
 * 实现已迁到 `@holiday/shared/almanac`：采集器写库与 API 按需兜底共用同一套算法，
 * 字段全部来自 `lunar-javascript` 的权威推算（不再用日期哈希随机抽词池）。
 */
export { generateAlmanacRow as generateAlmanac } from '@holiday/shared/almanac';
