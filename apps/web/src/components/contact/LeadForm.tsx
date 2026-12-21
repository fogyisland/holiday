'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 反馈与 Key 申请表单。
 *
 * 提交到**同源**的 `/api/v1/leads`（由 `app/api/v1/[...path]/route.ts` 代理到
 * Fastify），因此不需要后端地址、不会触发跨域预检。
 *
 * 三点设计：
 * - **必填只有三项**（称呼、邮箱、需求描述）。可选字段越多，表单完成率越低，
 *   而这三项对回复一份咨询已经够用。
 * - **蜜罐字段** `website` 对人不可见（移出视口），机器人填了就被
 *   服务端静默丢弃。
 * - **错误信息来自服务端**（`error.message`），不做本地「猜」——
 *   服务端才知道邮箱格式、长度限制这些真实规则。
 */

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

/** 用途。免费项目没有「套餐」，所以这里问的是用途而不是预算。 */
const USE_CASES = ['个人使用', '内部系统集成', '自建实例', '只是想反馈'];

interface FormState {
  name: string;
  email: string;
  company: string;
  phone: string;
  companySize: string;
  plan: string;
  message: string;
  website: string;
}

const EMPTY: FormState = {
  name: '',
  email: '',
  company: '',
  phone: '',
  companySize: '',
  plan: '',
  message: '',
  website: '',
};

export function LeadForm() {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const update = (key: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        throw new Error(body?.error?.message ?? `提交失败（${res.status}）`);
      }
      setDone(true);
      setForm(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="text-lg font-bold">已收到</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          你的咨询已经提交，我们会通过留下的邮箱回复。技术对接问题也欢迎直接写在需求描述里。
        </p>
        <button
          type="button"
          onClick={() => setDone(false)}
          className={cn(
            'mt-4 rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          再填一份
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">
            称呼 <span className="text-holiday-legal">*</span>
          </span>
          <input
            type="text"
            required
            maxLength={60}
            value={form.name}
            onChange={(e) => update('name')(e.target.value)}
            className={INPUT_CLASS}
            placeholder="怎么称呼你"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">
            邮箱 <span className="text-holiday-legal">*</span>
          </span>
          <input
            type="email"
            required
            maxLength={120}
            value={form.email}
            onChange={(e) => update('email')(e.target.value)}
            className={INPUT_CLASS}
            placeholder="用于回复你的咨询"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">公司</span>
          <input
            type="text"
            maxLength={120}
            value={form.company}
            onChange={(e) => update('company')(e.target.value)}
            className={INPUT_CLASS}
            placeholder="选填"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">电话</span>
          <input
            type="tel"
            maxLength={40}
            value={form.phone}
            onChange={(e) => update('phone')(e.target.value)}
            className={INPUT_CLASS}
            placeholder="选填"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">团队规模</span>
          <select
            value={form.companySize}
            onChange={(e) => update('companySize')(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">选填</option>
            {['1-20 人', '20-100 人', '100-500 人', '500 人以上'].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">用途</span>
          <select
            value={form.plan}
            onChange={(e) => update('plan')(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">选填</option>
            {USE_CASES.map((useCase) => (
              <option key={useCase} value={useCase}>
                {useCase}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm">
        <span className="mb-1 block font-medium">
          需求描述 <span className="text-holiday-legal">*</span>
        </span>
        <textarea
          required
          minLength={5}
          maxLength={2000}
          rows={5}
          value={form.message}
          onChange={(e) => update('message')(e.target.value)}
          className={INPUT_CLASS}
          placeholder="打算怎么用、要接进什么系统、对数据口径有没有特殊要求"
        />
      </label>

      {/* 蜜罐：对人不可见，对自动提交有效 */}
      <div aria-hidden="true" className="absolute left-[-9999px] top-[-9999px] h-0 w-0 overflow-hidden">
        <label>
          网站
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => update('website')(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className={cn(
          'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60',
          FOCUS_RING,
        )}
      >
        {submitting ? '提交中…' : '提交咨询'}
      </button>
      <p className="text-xs text-gray-600">
        我们只用这些信息回复你的咨询，不会转给第三方，也不会用于群发。
        本站免费开源，API 不需要购买凭证——Key 只用于提高限流和访问后台接口。
      </p>
    </form>
  );
}
