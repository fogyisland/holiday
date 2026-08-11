/**
 * 星座清单——从 `@holiday/shared` 单一来源派生。
 *
 * data-ingest 和 web 都依赖 `@holiday/shared`（前者已经在依赖图里；web 通过
 * `workspace:*` 引入），所以这里不再保留 web 局部常量，避免双份硬编码漂移。
 * `generateStaticParams` 和 `ZodiacPicker` 都从这份 re-export 派生。
 */
export { ZODIAC_SIGNS, ZODIAC_SIGN_SLUGS, isValidZodiacSign } from '@holiday/shared';