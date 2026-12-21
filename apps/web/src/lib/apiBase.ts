/**
 * API 基址。
 *
 * 单独成文件是因为它有**两个**消费者：服务端取数（`lib/api.ts`）和
 * 同源代理（`app/api/v1/[...path]/route.ts`）。两处各写一份的话，
 * 改了一处忘了另一处，症状是「页面上数据不对、但直接打 API 是对的」。
 *
 * `next.config.js` 的 `env` 段把它在构建期内联进产物，因此
 * `process.env.API_BASE_URL` 在这里读到的是**构建时**的值，
 * 不是运行时容器的值——部署时必须用同一份配置构建。
 *
 * 兜底值与仓库根 `package.json` 的 `config.port` 保持一致
 * （那是端口的唯一真相源；这里是构建期兜底，不会被单独改）。
 */
export const API_BASE_URL = process.env.API_BASE_URL ?? 'http://127.0.0.1:3856';
