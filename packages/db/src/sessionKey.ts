import { createHash } from 'node:crypto';

/**
 * 会话令牌在数据库里的存储键。
 *
 * ## 为什么要哈希
 *
 * 会话令牌是**明文**的会话凭据：拿到它就能直接用这个用户的身份。
 * 过去 `sessions.token` 存的是原始令牌，于是：
 *
 * - 数据库一旦泄露（备份文件、只读副本、SQL 注入读权限），
 *   攻击者拿到 `sessions` 表就能**立即**使用所有活跃会话；
 * - 而 API Token 存的是哈希（`token_hash`），两者标准不一致。
 *
 * 改成存 `sha256(token)` 之后，泄露数据库只能拿到一堆不可逆的摘要，
 * 想变成可用会话还得去撞原始令牌（256 位随机，不可行）。
 *
 * ## 兼容性
 *
 * 列名不变（`sessions.token`），只是里面存的东西变了。
 * 升级后旧会话自然查不到（拿明文去比摘要），用户重新登录一次即可 ——
 * 这比做一次带迁移的改表安全得多。
 */
export function sessionKey(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
