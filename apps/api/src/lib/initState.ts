import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  INITIALIZED_ENV_KEY,
  readEnvFileValue,
  writeEnvFileFromTemplate,
  writeEnvFileValue,
} from './envFile.js';

export { INITIALIZED_ENV_KEY, readEnvFileValue, writeEnvFileValue } from './envFile.js';

/**
 * 系统初始化状态的持久化标记。
 *
 * `/init` 完成初始化后会把 `is_initialized=true` 写入仓库根 `.env`：
 * - 若同级存在 `.env.example`，按模板生成完整 `.env`（保留注释与现有配置）；
 * - 否则退回到仅更新 `is_initialized` 键。
 * - 服务端据此在**未初始化**时把所有页面请求重定向到 `/init`；
 * - 初始化完成后 `/init` 被锁定，再访问会重定向回默认首页 `/`。
 *
 * 除了 `.env` 标记，数据库里的 `system_settings.initialized` 与用户数
 * 同样被视为「已初始化」——老部署没有 `.env` 标记也能正常工作。
 */

export interface InitState {
  /** 是否已完成初始化：`.env` 标记、数据库设置或已有用户任一为真。 */
  isInitialized(): Promise<boolean>;
  /** 初始化成功后调用：更新内存标记并写入 `.env` 的 `is_initialized=true`。 */
  markInitialized(): void;
}

export interface InitStateOptions {
  envFile?: string | null;
  /** `.env.example` 模板路径；缺省取 `.env` 同级的 `.env.example`。 */
  envExampleFile?: string | null;
  /** 查询数据库里的初始化状态（设置项或用户数）。 */
  isDatabaseInitialized: () => Promise<boolean>;
  /** `.env` 写入失败时的告警回调（不阻断初始化流程）。 */
  onEnvWriteError?: (error: unknown) => void;
}

export function createInitState(options: InitStateOptions): InitState {
  const envFile = options.envFile ?? null;
  // 只在配置了 envFile 时读取环境变量标记：测试默认不传 envFile，避免被本机环境干扰。
  const envInitialized =
    envFile !== null &&
    (process.env[INITIALIZED_ENV_KEY] === 'true' ||
      readEnvFileValue(envFile, INITIALIZED_ENV_KEY) === 'true');
  let cached = envInitialized;

  return {
    async isInitialized(): Promise<boolean> {
      if (cached) return true;
      if (await options.isDatabaseInitialized()) {
        cached = true;
        return true;
      }
      return false;
    },
    markInitialized(): void {
      cached = true;
      if (!envFile) return;
      try {
        const exampleFile = options.envExampleFile ?? join(dirname(envFile), '.env.example');
        if (existsSync(exampleFile)) {
          writeEnvFileFromTemplate({
            envFile,
            envExampleFile: exampleFile,
            overrides: { [INITIALIZED_ENV_KEY]: 'true' },
            backup: true,
          });
        } else {
          writeEnvFileValue(envFile, INITIALIZED_ENV_KEY, 'true');
        }
      } catch (error) {
        options.onEnvWriteError?.(error);
      }
    },
  };
}
