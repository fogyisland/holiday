'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

interface Tab {
  id: string;
  label: string;
  content: React.ReactNode;
}

export function Tabs({ tabs, defaultId }: { tabs: Tab[]; defaultId?: string }) {
  const [active, setActive] = useState(defaultId ?? tabs[0]?.id);
  return (
    <div>
      {/*
        role=tablist/tab/tabpanel + aria-selected 让读屏能播报"第 n 个，共 m 个，已选中"。
        这里**不**做 roving tabindex：不实现左右方向键的话，把非活动 tab 设成
        tabIndex=-1 会让它们键盘不可达，比不加 ARIA 更糟。保持每个 tab 都能 Tab 到。
      */}
      <div role="tablist" className="flex border-b border-season-border">
        {tabs.map((tab) => {
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`tabpanel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={cn(
                'px-4 py-2 text-sm',
                FOCUS_RING,
                isActive ? 'border-b-2 border-holiday-legal font-medium' : 'text-gray-600',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`tabpanel-${active}`} aria-labelledby={`tab-${active}`} className="py-4">
        {tabs.find((t) => t.id === active)?.content}
      </div>
    </div>
  );
}
