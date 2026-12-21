/**
 * gov.cn 公告检索与抓取的**转发层**。
 *
 * 实现已迁到 `@holiday/shared/govCn`——API 的「假日刷新」也要走同一条路。
 * 这里只做转发，不含任何逻辑。
 */
export {
  discoverNotice,
  fetchAndParseYear,
  fetchText,
  isPlausibleNotice,
  SEARCH_API,
  type DiscoveredNotice,
  type FetchOptions,
} from '@holiday/shared/govCn';
