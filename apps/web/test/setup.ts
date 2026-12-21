import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

/**
 * 每个用例结束后卸载已挂载的 React 树。
 *
 * vitest 配置里 `globals: false`，@testing-library/react 不会自动注册 afterEach(cleanup)。
 * 不卸载的话，React 调度器残留的 `processImmediate` 会在测试环境销毁后继续执行，
 * 抛出 `ReferenceError: window is not defined` 的未捕获异常，让「全绿」的测试以退出码 1 结束。
 */
afterEach(() => {
  cleanup();
});
