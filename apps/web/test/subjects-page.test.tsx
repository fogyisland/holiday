import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SubjectSelector } from '../src/components/subjects/SubjectSelector';
import { clearCurrentUserCache } from '../src/lib/authClient';

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

const MOCK_RESULT = {
  data: {
    mode: '3+1+2',
    combinations: [
      {
        subjects: ['physics', 'chemistry', 'biology'],
        label: '物理 + 化学 + 生物',
        openGroups: ['computer'],
        blockedGroups: [],
        coverage: 0.95,
        targetCoverage: 1,
        blockedTargets: [],
        advantage: 0.8,
        balance: 0.9,
        dropImpact: [{ subjectId: 'physics', coverageWithout: 0.8, loss: 0.15 }],
        score: 0.912,
        mysticalScore: null,
        mysticalMatches: [],
        notes: ['测试建议'],
      },
      {
        subjects: ['physics', 'chemistry', 'geography'],
        label: '物理 + 化学 + 地理',
        openGroups: ['computer'],
        blockedGroups: [],
        coverage: 0.9,
        targetCoverage: 1,
        blockedTargets: [],
        advantage: 0.78,
        balance: 0.85,
        dropImpact: [],
        score: 0.875,
        mysticalScore: null,
        mysticalMatches: [],
        notes: [],
      },
    ],
    subjectAnalysis: [
      {
        subjectId: 'physics',
        usedRank: 120,
        bestRank: 120,
        bestScore: null,
        percentile: 0.88,
        z: 1.2,
        assignedScore: 88,
        notes: [],
      },
    ],
    bazi: null,
    requirements: { version: '2021', note: '参考', source: '教育部' },
    notes: ['仅作参考'],
  },
};

const storageMap = new Map<string, string>();
const storageMock: Storage = {
  get length() {
    return storageMap.size;
  },
  clear: () => storageMap.clear(),
  getItem: (key) => storageMap.get(key) ?? null,
  key: (index) => Array.from(storageMap.keys())[index] ?? null,
  removeItem: (key) => {
    storageMap.delete(key);
  },
  setItem: (key, value) => {
    storageMap.set(key, String(value));
  },
};

describe('SubjectSelector 选科推荐工作台', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: storageMock });
    storageMap.clear();
    clearCurrentUserCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url === '/api/v1/auth/me') return jsonResponse({ error: { message: '未登录' } }, 401);
        if (url === '/api/v1/subjects/requirements') {
          return jsonResponse({ error: { message: 'unavailable' } }, 503);
        }
        if (url === '/api/v1/subjects/recommend' && method === 'POST') {
          return jsonResponse(MOCK_RESULT);
        }
        return jsonResponse({ error: { message: 'unexpected' } }, 500);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    storageMap.clear();
  });

  it('渲染四步流程、专业搜索与评分说明，并校验空表单', async () => {
    render(<SubjectSelector />);
    expect(screen.getByText('选科流程')).toBeTruthy();
    expect(screen.getByText('三步看懂推荐逻辑')).toBeTruthy();
    expect(screen.getByText('评分依据')).toBeTruthy();
    expect(screen.getByText('展开全部 47 个专业类')).toBeTruthy();

    // 专业搜索 + 学科门类筛选
    const search = screen.getByLabelText('搜索目标专业');
    fireEvent.change(search, { target: { value: '公安' } });
    expect(screen.getByRole('button', { name: '公安学类' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '计算机类' })).toBeNull();
    fireEvent.change(search, { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: '工学' }));
    expect(screen.getByRole('button', { name: '计算机类' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '法学类' })).toBeNull();

    // 空表单校验：不触发推荐接口
    fireEvent.click(screen.getByRole('button', { name: '生成选科推荐' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      '请至少填写一个科目的位次或分数',
    );
    const fetchMock = vi.mocked(fetch);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url) === '/api/v1/subjects/recommend'),
    ).toBe(false);
  });

  it('自动保存草稿并提交位次生成推荐结果', async () => {
    render(<SubjectSelector />);
    const rankInput = screen.getByLabelText('物理 第 1 次 位次');
    fireEvent.change(rankInput, { target: { value: '120' } });

    await waitFor(
      () => {
        const raw = window.localStorage.getItem('holiday_subjects_draft_v1');
        expect(raw).toContain('"rank":"120"');
      },
      { timeout: 2000 },
    );

    fireEvent.click(screen.getByRole('button', { name: '生成选科推荐' }));
    expect(await screen.findByText('首选推荐')).toBeTruthy();
    expect(screen.getByText('物理 + 化学 + 生物')).toBeTruthy();
    expect(screen.getByText(/测试建议/)).toBeTruthy();
    expect(screen.getByText('各科位次分析')).toBeTruthy();

    const fetchMock = vi.mocked(fetch);
    const call = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/v1/subjects/recommend' && (init?.method ?? 'GET') === 'POST',
    );
    expect(call).toBeTruthy();
    const payload = JSON.parse(String(call?.[1]?.body)) as {
      mode: string;
      subjects: Array<{ subjectId: string; exams: Array<{ rank: number | null }> }>;
    };
    expect(payload.mode).toBe('3+1+2');
    expect(payload.subjects[0]?.subjectId).toBe('physics');
    expect(payload.subjects[0]?.exams[0]?.rank).toBe(120);
  });
});
