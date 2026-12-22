import type { FastifyInstance } from 'fastify';

/** 只用到进程对象的这两个能力，便于在测试里注入假进程。 */
export interface SignalTarget {
  once(event: 'SIGTERM' | 'SIGINT', listener: () => void): unknown;
  exit(code: number): void;
}

/**
 * 注册优雅停机。
 *
 * ## 为什么需要它
 *
 * 没有它的时候，systemd / `docker stop` / Ctrl+C 发来的 SIGTERM 会走
 * Node 的默认行为——**立即退出**。在途的请求会被硬掐断，写到一半的
 * 数据库事务可能只提交了一半，连接池也不会正常关闭。
 *
 * 现在收到信号后：
 * 1. `app.close()` —— Fastify 停止接收新连接、等在途请求收尾；
 * 2. `onClose` 钩子关掉数据库句柄、清掉会话清理定时器；
 * 3. 正常退出（exit 0）。
 *
 * 超过 `timeoutMs` 还没关完就强制退出（exit 1），避免进程吊死在那里。
 */
export function installGracefulShutdown(
  app: FastifyInstance,
  target: SignalTarget = process as unknown as SignalTarget,
  timeoutMs = 10_000,
): void {
  let closing = false;

  const shutdown = (signal: string) => {
    if (closing) return; // 重复信号只处理一次
    closing = true;
    app.log.info({ signal }, '收到停机信号，开始优雅关闭');

    const timer = setTimeout(() => {
      app.log.error(`优雅关闭超过 ${timeoutMs}ms，强制退出`);
      target.exit(1);
    }, timeoutMs);
    timer.unref?.();

    app
      .close()
      .then(() => {
        clearTimeout(timer);
        target.exit(0);
      })
      .catch((err) => {
        clearTimeout(timer);
        app.log.error({ err }, '优雅关闭失败');
        target.exit(1);
      });
  };

  target.once('SIGTERM', () => shutdown('SIGTERM'));
  target.once('SIGINT', () => shutdown('SIGINT'));
}
