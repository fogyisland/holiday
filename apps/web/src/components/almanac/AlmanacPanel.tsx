import { Card } from '@/components/ui/Card';
import { YiJiList } from './YiJiList';
import { DirectionCompass } from './DirectionCompass';
import type { Almanac } from '@holiday/shared';

/**
 * 农历日期行。任一字段为 null 时整体隐藏，避免渲染出 "null年 null月null日"。
 */
function LunarLine({ almanac }: { almanac: Almanac }) {
  const parts = [almanac.lunarYear, almanac.monthZh, almanac.dayZh]
    .filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  return (
    <h2 className="text-2xl font-bold">
      {parts.join('')}
    </h2>
  );
}

/**
 * 干支行。任一字段为 null 时整体隐藏。
 */
function GanzhiLine({ almanac }: { almanac: Almanac }) {
  const parts = [
    almanac.ganzhiYear ? `${almanac.ganzhiYear}年` : null,
    almanac.ganzhiMonth ? `${almanac.ganzhiMonth}月` : null,
    almanac.ganzhiDay ? `${almanac.ganzhiDay}日` : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  return (
    <p className="mt-1 text-xs text-gray-500">干支 {parts.join(' ')}</p>
  );
}

/**
 * 冲煞行。两个字段都为 null 时隐藏；只有一个非 null 时只显示那一个。
 */
function ChongLine({ almanac }: { almanac: Almanac }) {
  const chong = almanac.chong;
  const xingxiu = almanac.xingxiu;
  if (chong === null && xingxiu === null) return null;
  return (
    <div className="mt-4">
      <p className="text-xs text-gray-500">冲煞 · 星宿</p>
      <p className="text-sm">
        {chong ?? '—'}
        {xingxiu ? ` · 星宿 ${xingxiu}` : ''}
      </p>
    </div>
  );
}

/**
 * 彭祖百忌。`pengzu` 是联合类型：`{ gan; zhi }` 或空对象 `{}`。
 * 不能直接访问 `.gan` / `.zhi`，需要先用 `'gan' in almanac.pengzu` 收窄类型。
 * 收窄后依然要再校验字段值非空字符串——防御性编程。
 */
function PengzuBlock({ pengzu }: { pengzu: Almanac['pengzu'] }) {
  if (!('gan' in pengzu)) return null;
  const gan = pengzu.gan?.trim();
  const zhi = pengzu.zhi?.trim();
  if (!gan && !zhi) return null;
  return (
    <div className="mt-4">
      <p className="text-xs text-gray-500">彭祖百忌</p>
      {gan && <p className="mt-1 text-xs">{gan}</p>}
      {zhi && <p className="mt-1 text-xs">{zhi}</p>}
    </div>
  );
}

function JoinLine({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="mt-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-sm">{items.length > 0 ? items.join(' · ') : '—'}</p>
    </div>
  );
}

/**
 * 单日的完整黄历面板。几乎每个字段都可能为 null，所以各区块都做了空值收敛。
 */
export function AlmanacPanel({ almanac }: { almanac: Almanac }) {
  return (
    <Card>
      <div className="mb-4">
        <p className="text-sm text-gray-500">{almanac.date}</p>
        <LunarLine almanac={almanac} />
        <GanzhiLine almanac={almanac} />
      </div>
      <YiJiList yi={almanac.yi} ji={almanac.ji} />
      <ChongLine almanac={almanac} />
      <JoinLine label="吉神" items={almanac.jishen} />
      <JoinLine label="凶神" items={almanac.xiongshen} />
      <PengzuBlock pengzu={almanac.pengzu} />
      <div className="mt-6">
        <DirectionCompass
          caiShen={almanac.caiShen}
          xiShen={almanac.xiShen}
          fuShen={almanac.fuShen}
        />
      </div>
    </Card>
  );
}
