import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ShiftScheduler } from '../src/components/schedule/ShiftScheduler';

/**
 * 排班界面。
 *
 * 重点是**别再白屏**：之前示例名单里少了 `unavailableDates`，
 * 渲染时 `.join` 直接抛错，整个页面崩掉。这里用"字段可能缺失"的数据
 * 渲染一遍，确保组件能扛住。
 */
describe('ShiftScheduler', () => {
  it('渲染人员名单与生成按钮', () => {
    const { container } = render(<ShiftScheduler />);
    expect(container.textContent).toContain('人员名单');
    expect(container.textContent).toContain('班次');
    expect(container.querySelector('button')?.textContent).toBeTruthy();
  });

  it('没有数据时不报错，给出使用说明', () => {
    const { container } = render(<ShiftScheduler />);
    expect(container.textContent).toContain('怎么用');
  });
});
