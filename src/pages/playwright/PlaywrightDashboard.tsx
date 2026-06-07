import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  Card, Table, Tag, Select, Input, Tooltip, Progress, Badge,
  Row, Col, Tabs, Empty, Alert, Typography, Space,
  Button, Spin,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined, CloseCircleOutlined, MinusCircleOutlined,
  ClockCircleOutlined, FileSearchOutlined, BugOutlined,
  ThunderboltOutlined, SafetyCertificateOutlined, ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';

import {
  PlaywrightStats, TestCase, ScopeRow, ErrorCategory, ERROR_CATEGORY_META,
  PlaywrightRunSummary,
} from '../../types/playwright.ts';
import demoStats from '../../data/demoStats.ts';
import { parseImportedPlaywrightFile } from './playwrightImport.ts';
import { useNavigate } from 'react-router-dom';

declare const process: {
  env: {
    REACT_APP_API_URL?: string;
  };
};

const { Title, Text } = Typography;
const { Option } = Select;

const API_BASE_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5180/api').replace(/\/$/, '');
const PLAYWRIGHT_STATS_URL = `${API_BASE_URL}/PlaywrightStats`;
const PLAYWRIGHT_RUNS_URL = `${PLAYWRIGHT_STATS_URL}/runs`;

const normalizeImportPath = (path = '') => path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();

const pathCandidates = (path = ''): string[] => {
  const normalized = normalizeImportPath(path);
  const candidates = new Set<string>();

  if (!normalized) {
    return [];
  }

  candidates.add(normalized);

  let start = 0;
  while (start < normalized.length) {
    const slashIndex = normalized.indexOf('/', start);
    if (slashIndex < 0) {
      break;
    }

    const candidate = normalized.slice(slashIndex + 1);
    if (candidate) {
      candidates.add(candidate);
    }

    start = slashIndex + 1;
  }

  const dataIndex = normalized.indexOf('data/');
  if (dataIndex >= 0) {
    candidates.add(normalized.slice(dataIndex));
  }

  const testResultsIndex = normalized.indexOf('test-results/');
  if (testResultsIndex >= 0) {
    candidates.add(normalized.slice(testResultsIndex));
  }

  const fileName = normalized.split('/').pop();
  if (fileName) {
    candidates.add(fileName);
  }

  return [...candidates].filter(Boolean);
};

const buildAttachmentTextByPath = async (files: File[]): Promise<Map<string, string>> => {
  const attachmentTextByPath = new Map<string, string>();

  await Promise.all(files.map(async (currentFile) => {
    const fileText = await currentFile.text();
    const candidates = new Set<string>([
      ...pathCandidates(currentFile.webkitRelativePath || currentFile.name),
      ...pathCandidates(currentFile.name),
    ]);

    for (const candidate of candidates) {
      if (candidate) {
        attachmentTextByPath.set(candidate, fileText);
      }
    }
  }));

  return attachmentTextByPath;
};

// ─── Constants ─────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  passed:  { color: '#3B6D11', bg: '#EAF3DE', text: 'Passed', icon: <CheckCircleOutlined /> },
  failed:  { color: '#A32D2D', bg: '#FCEBEB', text: 'Failed', icon: <CloseCircleOutlined /> },
  skipped: { color: '#854F0B', bg: '#FAEEDA', text: 'Skipped', icon: <MinusCircleOutlined /> },
};

const SCORE_COLOR = (score: number) =>
  score >= 80 ? '#3B6D11' : score >= 60 ? '#BA7517' : '#E24B4A';

const ScoreCell: React.FC<{ value: number }> = ({ value }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 80 }}>
    <div style={{
      flex: 1, height: 4, background: '#f0f0f0', borderRadius: 2, overflow: 'hidden',
    }}>
      <div style={{
        width: `${value}%`, height: '100%',
        background: SCORE_COLOR(value), borderRadius: 2, transition: 'width 0.4s',
      }} />
    </div>
    <span style={{ fontSize: 12, color: SCORE_COLOR(value), fontWeight: 600, minWidth: 32 }}>
      {value}%
    </span>
  </div>
);

// ─── Sub-components ────────────────────────────────────────────────────────

const SummaryCards: React.FC<{ stats: PlaywrightStats }> = ({ stats }) => {
  const { summary } = stats;
  const dur = summary.totalDuration;
  const durStr = dur >= 60000
    ? `${Math.floor(dur / 60000)}m ${Math.round((dur % 60000) / 1000)}s`
    : `${(dur / 1000).toFixed(1)}s`;

  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      {[
        {
          title: 'Total Testcases', value: summary.total,
          suffix: undefined, color: '#1a1a1a',
          icon: <FileSearchOutlined style={{ fontSize: 20, color: '#888' }} />,
        },
        {
          title: 'Normal Cases', value: summary.passed,
          suffix: `${summary.passRate}% pass rate`, color: '#3B6D11',
          icon: <CheckCircleOutlined style={{ fontSize: 20, color: '#3B6D11' }} />,
        },
        {
          title: 'Exception Cases', value: summary.failed,
          suffix: `${summary.skipped} skipped`, color: '#A32D2D',
          icon: <BugOutlined style={{ fontSize: 20, color: '#A32D2D' }} />,
        },
        {
          title: 'Scope Coverage', value: `${summary.coveredScopeCount}/${summary.totalScopeCount}`,
          suffix: `${Math.round((summary.coveredScopeCount / summary.totalScopeCount) * 100)}%`,
          color: '#185FA5',
          icon: <SafetyCertificateOutlined style={{ fontSize: 20, color: '#185FA5' }} />,
        },
        {
          title: 'Total Duration', value: durStr,
          suffix: undefined, color: '#534AB7',
          icon: <ClockCircleOutlined style={{ fontSize: 20, color: '#534AB7' }} />,
        },
      ].map((item) => (
        <Col xs={12} sm={8} md={8} lg={4} key={item.title}>
          <Card
            size="small"
            style={{ borderRadius: 12, border: '1px solid #f0f0f0' }}
            bodyStyle={{ padding: '16px 18px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 12, color: '#888', marginBottom: 6 }}>{item.title}</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: item.color, lineHeight: 1.1 }}>
                  {item.value}
                </div>
                {item.suffix && (
                  <div style={{ fontSize: 12, color: '#aaa', marginTop: 4 }}>{item.suffix}</div>
                )}
              </div>
              {item.icon}
            </div>
          </Card>
        </Col>
      ))}
    </Row>
  );
};

const CategoryRadar: React.FC<{ scores: Record<string, number> }> = ({ scores }) => {
  const cats = Object.keys(ERROR_CATEGORY_META) as ErrorCategory[];
  const option = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'item' },
    radar: {
      indicator: cats.map((c) => ({ name: ERROR_CATEGORY_META[c].label, max: 100 })),
      radius: '65%',
      splitNumber: 4,
      axisName: { color: '#555', fontSize: 11 },
      splitArea: { areaStyle: { color: ['rgba(0,0,0,0.02)', 'rgba(0,0,0,0.04)'] } },
      splitLine: { lineStyle: { color: '#e8e8e8' } },
    },
    series: [{
      type: 'radar',
      data: [{
        value: cats.map((c) => scores[c] ?? 0),
        name: 'Quality Score',
        areaStyle: { color: 'rgba(24, 95, 165, 0.12)' },
        lineStyle: { color: '#185FA5', width: 2 },
        itemStyle: { color: '#185FA5' },
      }],
    }],
  };
  return <ReactECharts option={option} style={{ height: 280 }} />;
};

const CategoryBarChart: React.FC<{ scores: Record<string, number> }> = ({ scores }) => {
  const cats = Object.keys(ERROR_CATEGORY_META) as ErrorCategory[];
  const option = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', formatter: (p: any) => `${p[0].name}: ${p[0].value}%` },
    grid: { left: 20, right: 30, top: 10, bottom: 60, containLabel: true },
    xAxis: {
      type: 'category',
      data: cats.map((c) => ERROR_CATEGORY_META[c].label),
      axisLabel: { fontSize: 11, interval: 0, rotate: 20, color: '#555' },
      axisLine: { lineStyle: { color: '#e8e8e8' } },
    },
    yAxis: {
      type: 'value', min: 0, max: 100,
      axisLabel: { formatter: (v: number) => `${v}%`, fontSize: 11, color: '#888' },
      splitLine: { lineStyle: { color: '#f5f5f5' } },
    },
    series: [{
      type: 'bar',
      data: cats.map((c) => ({
        value: scores[c] ?? 0,
        itemStyle: { color: scores[c] >= 80 ? '#3B6D11' : scores[c] >= 60 ? '#BA7517' : '#E24B4A', borderRadius: [4, 4, 0, 0] },
      })),
      barMaxWidth: 48,
      label: { show: true, position: 'top', formatter: (p: any) => `${p.value}%`, fontSize: 11, color: '#555' },
    }],
  };
  return <ReactECharts option={option} style={{ height: 260 }} />;
};

const ErrorPieChart: React.FC<{ breakdown: PlaywrightStats['errorBreakdown'] }> = ({ breakdown }) => {
  if (!breakdown.length) return <Empty description="No failed test cases" style={{ padding: 40 }} />;
  const option = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'item', formatter: '{b}: {c} cases ({d}%)' },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      type: 'pie',
      radius: ['38%', '65%'],
      center: ['50%', '42%'],
      data: breakdown.map((item) => ({
        name: ERROR_CATEGORY_META[item.category]?.label || item.category,
        value: item.count,
        itemStyle: { color: ERROR_CATEGORY_META[item.category]?.color || '#888' },
      })),
      label: { fontSize: 11 },
      emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.15)' } },
    }],
  };
  return <ReactECharts option={option} style={{ height: 280 }} />;
};

const PassRateChart: React.FC<{ rows: ScopeRow[] }> = ({ rows }) => {
  const sorted = [...rows].sort((a, b) => {
    const ra = a.testcases ? a.normalCases / a.testcases : 0;
    const rb = b.testcases ? b.normalCases / b.testcases : 0;
    return rb - ra;
  });
  const option = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis' },
    grid: { left: 10, right: 30, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', max: 100, axisLabel: { formatter: (v: number) => `${v}%`, fontSize: 11 }, splitLine: { lineStyle: { color: '#f5f5f5' } } },
    yAxis: {
      type: 'category',
      data: sorted.map((r) => r.scope),
      axisLabel: { fontSize: 11, color: '#555' },
    },
    series: [
      {
        name: 'Passed',
        type: 'bar',
        stack: 'total',
        data: sorted.map((r) => Math.round(r.testcases ? (r.normalCases / r.testcases) * 100 : 0)),
        itemStyle: { color: '#3B6D11', borderRadius: [0, 0, 0, 0] },
        label: { show: true, position: 'insideLeft', formatter: (p: any) => p.value > 10 ? `${p.value}%` : '', fontSize: 10, color: '#fff' },
      },
      {
        name: 'Failed',
        type: 'bar',
        stack: 'total',
        data: sorted.map((r) => Math.round(r.testcases ? (r.exceptionCases / r.testcases) * 100 : 0)),
        itemStyle: { color: '#E24B4A' },
      },
      {
        name: 'Skipped',
        type: 'bar',
        stack: 'total',
        data: sorted.map((r) => Math.round(r.testcases ? (r.skipped / r.testcases) * 100 : 0)),
        itemStyle: { color: '#EF9F27', borderRadius: [0, 4, 4, 0] },
      },
    ],
  };
  return <ReactECharts option={option} style={{ height: Math.max(240, sorted.length * 38 + 40) }} />;
};

// ─── Scope Summary Table ────────────────────────────────────────────────────

const ScopeTable: React.FC<{ rows: ScopeRow[] }> = ({ rows }) => {
  const CATS = Object.keys(ERROR_CATEGORY_META) as ErrorCategory[];
  const columns: ColumnsType<ScopeRow> = [
    {
      title: 'Scope', dataIndex: 'scope', fixed: 'left', width: 160,
      render: (v: string) => (
        <Tag color="blue" style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Tag>
      ),
    },
    {
      title: 'Testcases', dataIndex: 'testcases', align: 'center', width: 90,
      render: (v: number) => <strong>{v}</strong>,
    },
    {
      title: 'Normal Cases', dataIndex: 'normalCases', align: 'center', width: 110,
      render: (v: number) => <span style={{ color: '#3B6D11', fontWeight: 600 }}>{v}</span>,
    },
    {
      title: 'Exception Cases', dataIndex: 'exceptionCases', align: 'center', width: 130,
      render: (v: number) => v > 0
        ? <span style={{ color: '#A32D2D', fontWeight: 600 }}>{v}</span>
        : <span style={{ color: '#aaa' }}>0</span>,
    },
    ...CATS.map((cat) => ({
      title: (
        <Tooltip title={ERROR_CATEGORY_META[cat].label}>
          <span style={{ fontSize: 11 }}>{cat.split(' ')[0]}</span>
        </Tooltip>
      ),
      dataIndex: cat,
      width: 110,
      render: (v: number) => <ScoreCell value={v} />,
    })),
  ];

  return (
    <Table
      dataSource={rows}
      columns={columns}
      rowKey="scope"
      size="small"
      pagination={false}
      scroll={{ x: 'max-content' }}
      rowClassName={(r) => r.exceptionCases > 0 ? 'row-has-error' : ''}
      style={{ fontSize: 13 }}
    />
  );
};

// ─── Test Case Detail Table ────────────────────────────────────────────────

const CaseTable: React.FC<{ cases: TestCase[]; onOpenDetailCase?: (testCase: TestCase) => void }> = ({ cases, onOpenDetailCase }) => {
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [catFilter, setCatFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const scopes = useMemo(() => [...new Set(cases.map((c) => c.scope))].sort(), [cases]);

  const filtered = useMemo(() => cases.filter((c) =>
    (!scopeFilter || c.scope === scopeFilter) &&
    (!statusFilter || c.status === statusFilter) &&
    (!catFilter || c.errorCategory === catFilter) &&
    (!search || c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.errorMessage.toLowerCase().includes(search.toLowerCase()))
  ), [cases, scopeFilter, statusFilter, catFilter, search]);

  const columns: ColumnsType<TestCase> = [
    {
      title: 'Test Case', dataIndex: 'title',
      render: (v: string, r) => (
        <div>
          <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
          {r.file && (
            <div style={{ fontSize: 11, color: '#aaa', marginTop: 2, fontFamily: 'monospace' }}>
              {r.file}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Scope', dataIndex: 'scope', width: 160,
      render: (v: string) => <Tag color="blue" style={{ fontSize: 11 }}>{v}</Tag>,
    },
    {
      title: 'Status', dataIndex: 'status', width: 90, align: 'center',
      render: (v: string) => {
        const cfg = STATUS_CONFIG[v as keyof typeof STATUS_CONFIG];
        return (
          <Tag style={{ background: cfg.bg, color: cfg.color, border: 'none', fontWeight: 600 }}>
            {cfg.icon} {cfg.text}
          </Tag>
        );
      },
    },
    {
      title: 'Error Category', dataIndex: 'errorCategory', width: 170,
      render: (v: ErrorCategory | null) => v ? (
        <Tag style={{
          background: `${ERROR_CATEGORY_META[v]?.color}18`,
          color: ERROR_CATEGORY_META[v]?.color,
          border: `1px solid ${ERROR_CATEGORY_META[v]?.color}40`,
          fontSize: 11,
        }}>
          {v}
        </Tag>
      ) : <span style={{ color: '#ccc' }}>—</span>,
    },
    {
      title: 'Error Message', dataIndex: 'errorMessage',
      render: (v: string, record) => v ? (
        <Tooltip title={onOpenDetailCase ? 'Open testcase detail' : v}>
          <button
            type="button"
            onClick={() => onOpenDetailCase?.(record)}
            style={{
              appearance: 'none',
              border: 'none',
              padding: 0,
              margin: 0,
              background: 'transparent',
              width: '100%',
              textAlign: 'left',
              cursor: onOpenDetailCase ? 'pointer' : 'default',
            }}
          >
            <code style={{
              fontSize: 11, color: '#A32D2D', background: '#FCEBEB',
              padding: '2px 6px', borderRadius: 4, display: 'block',
              maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              textDecoration: onOpenDetailCase ? 'underline dotted' : 'none',
            }}>
              {v}
            </code>
          </button>
        </Tooltip>
      ) : <span style={{ color: '#ccc' }}>—</span>,
    },
    {
      title: 'Duration', dataIndex: 'duration', width: 90, align: 'right',
      render: (v: number) => v > 0
        ? <span style={{ fontSize: 12, color: v > 5000 ? '#A32D2D' : '#555' }}>
            {v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${v}ms`}
          </span>
        : <span style={{ color: '#ccc' }}>—</span>,
      sorter: (a, b) => a.duration - b.duration,
    },
    {
      title: 'Retries', dataIndex: 'retries', width: 70, align: 'center',
      render: (v: number) => v > 0
        ? <Badge count={v} color="#EF9F27" style={{ fontSize: 11 }} />
        : <span style={{ color: '#ccc' }}>0</span>,
    },
  ];

  return (
    <div>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          placeholder="Search test case title / error message"
          value={search} onChange={(e) => setSearch(e.target.value)}
          style={{ width: 240 }} allowClear size="small"
        />
        <Select
          placeholder="All scopes" value={scopeFilter || undefined}
          onChange={(v) => setScopeFilter(v || '')} allowClear style={{ width: 170 }} size="small"
        >
          {scopes.map((s) => <Option key={s} value={s}>{s}</Option>)}
        </Select>
        <Select
          placeholder="All statuses" value={statusFilter || undefined}
          onChange={(v) => setStatusFilter(v || '')} allowClear style={{ width: 110 }} size="small"
        >
          <Option value="passed">Passed</Option>
          <Option value="failed">Failed</Option>
          <Option value="skipped">Skipped</Option>
        </Select>
        <Select
          placeholder="All error categories" value={catFilter || undefined}
          onChange={(v) => setCatFilter(v || '')} allowClear style={{ width: 190 }} size="small"
        >
          {Object.keys(ERROR_CATEGORY_META).map((c) => (
            <Option key={c} value={c}>{c}</Option>
          ))}
        </Select>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {filtered.length} test cases
        </Text>
      </Space>
      <Table
        dataSource={filtered}
        columns={columns}
        rowKey="id"
        size="small"
        pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} test cases` }}
        scroll={{ x: 'max-content' }}
        rowClassName={(r) => r.status === 'failed' ? 'row-failed' : ''}
      />
    </div>
  );
};

// ─── Error Breakdown Panel ─────────────────────────────────────────────────

const ErrorBreakdown: React.FC<{ breakdown: PlaywrightStats['errorBreakdown']; onOpenDetailCase?: (testCase: TestCase) => void }> = ({ breakdown, onOpenDetailCase }) => {
  if (!breakdown.length) {
    return (
      <Alert
        type="success" showIcon
        message="All tests passed"
        description="There are no failed test cases, so no error analysis is needed."
        style={{ borderRadius: 8 }}
      />
    );
  }

  return (
    <div>
      {breakdown.map((item) => {
        const meta = ERROR_CATEGORY_META[item.category];
        return (
          <Card
            key={item.category}
            size="small"
            style={{ marginBottom: 12, borderRadius: 10, borderLeft: `4px solid ${meta?.color || '#888'}` }}
            bodyStyle={{ padding: '14px 16px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <span style={{ fontWeight: 700, fontSize: 14, color: meta?.color }}>{item.category}</span>
                <span style={{ marginLeft: 8, fontSize: 12, color: '#888' }}>— {meta?.label}</span>
              </div>
              <Tag color="red" style={{ fontWeight: 700, fontSize: 13 }}>{item.count} cases</Tag>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {item.cases.map((c) => (
                <div key={c.id} style={{
                  background: '#fafafa', borderRadius: 6, padding: '8px 12px',
                  border: '1px solid #f0f0f0',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>{c.title}</div>
                      <div style={{ marginTop: 2, fontSize: 12, color: '#888' }}>
                        {c.file || 'Unknown file'}
                      </div>
                    </div>
                    <Tag style={{ fontSize: 10, marginLeft: 8, flexShrink: 0 }} color="blue">{c.scope}</Tag>
                  </div>
                  {c.errorMessage && (
                    <button
                      type="button"
                      onClick={() => onOpenDetailCase?.(c)}
                      style={{
                        appearance: 'none',
                        border: 'none',
                        padding: 0,
                        margin: 0,
                        background: 'transparent',
                        width: '100%',
                        textAlign: 'left',
                        cursor: onOpenDetailCase ? 'pointer' : 'default',
                      }}
                    >
                      <code style={{
                        display: 'block', marginTop: 6, fontSize: 11, lineHeight: 1.5,
                        color: '#A32D2D', background: '#FCEBEB',
                        padding: '8px 10px', borderRadius: 4,
                        wordBreak: 'break-word', whiteSpace: 'pre-wrap',
                        textDecoration: onOpenDetailCase ? 'underline dotted' : 'none',
                      }}>
                        {c.errorMessage.slice(0, 200)}
                      </code>
                    </button>
                  )}
                  <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Tag color={meta?.color || 'default'} style={{ marginRight: 0 }}>{item.category}</Tag>
                    <Tag color={c.status === 'failed' ? 'red' : 'default'} style={{ marginRight: 0 }}>{c.status}</Tag>
                    <Tag style={{ marginRight: 0 }}>{c.duration} ms</Tag>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
};

// ─── Main Dashboard Component ──────────────────────────────────────────────

const PlaywrightDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<PlaywrightStats | null>(null);
  const [runs, setRuns] = useState<PlaywrightRunSummary[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const selectedRunIdRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    selectedRunIdRef.current = selectedRunId;
  }, [selectedRunId]);

  useEffect(() => {
    const input = importInputRef.current;
    if (!input) {
      return;
    }

    input.setAttribute('webkitdirectory', '');
    input.setAttribute('multiple', '');
  }, []);

  useEffect(() => {
    importInputRef.current?.setAttribute('webkitdirectory', '');
    importInputRef.current?.setAttribute('multiple', '');
  }, []);

  const loadStats = useCallback(async (runId?: number | null) => {
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const headers: HeadersInit = { Accept: 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(runId ? `${PLAYWRIGHT_STATS_URL}?runId=${runId}` : PLAYWRIGHT_STATS_URL, { headers });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json() as PlaywrightStats;
      setStats(data);
      if (data.runId != null) {
        setSelectedRunId(data.runId);
      }
    } catch (fetchError) {
      // eslint-disable-next-line no-console
      console.error('[PlaywrightDashboard] Failed to load stats:', fetchError);
      setStats(demoStats);
      setError(fetchError instanceof Error ? fetchError.message : 'Failed to load Playwright stats');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRuns = useCallback(async () => {
    setLoadingRuns(true);

    try {
      const token = localStorage.getItem('token');
      const headers: HeadersInit = { Accept: 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(PLAYWRIGHT_RUNS_URL, { headers });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json() as PlaywrightRunSummary[];
      setRuns(data);

      if (data.length > 0) {
        const currentSelected = selectedRunIdRef.current;
        const nextRunId = currentSelected != null && data.some((run) => run.id === currentSelected)
          ? currentSelected
          : data[0].id;
        setSelectedRunId(nextRunId);
        await loadStats(nextRunId);
      } else {
        setSelectedRunId(null);
        await loadStats();
      }
    } catch (fetchError) {
      // eslint-disable-next-line no-console
      console.error('[PlaywrightDashboard] Failed to load runs:', fetchError);
      await loadStats();
    } finally {
      setLoadingRuns(false);
    }
  }, [loadStats]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleImportFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length) {
      return;
    }

    const file = files.find((currentFile) => {
      const relativePath = normalizeImportPath(currentFile.webkitRelativePath || currentFile.name);
      return /(^|\/)index\.html?$/i.test(relativePath) || currentFile.name.toLowerCase().endsWith('.json');
    }) || files[0];

    setImporting(true);
    setError(null);

    try {
      const fileText = await file.text();
      const attachmentTextByPath = files.length > 1 ? await buildAttachmentTextByPath(files) : undefined;
      const importedStats = await parseImportedPlaywrightFile(file, fileText, attachmentTextByPath);

      const token = localStorage.getItem('token');
      const headers: HeadersInit = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(`${PLAYWRIGHT_STATS_URL}/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sourceName: file.name,
          reportJson: JSON.stringify(importedStats),
          attachmentTextByPath: attachmentTextByPath ? Object.fromEntries(attachmentTextByPath) : null,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `HTTP ${response.status}`);
      }

      const savedStats = await response.json() as PlaywrightStats;
      setStats(savedStats);
      setSelectedRunId(savedStats.runId ?? null);
      setActiveTab('overview');

      await loadRuns();
    } catch (importError) {
      // eslint-disable-next-line no-console
      console.error('[PlaywrightDashboard] Failed to import report:', importError);
      setError(importError instanceof Error ? importError.message : 'Failed to import Playwright report');
      setStats(demoStats);
    } finally {
      setImporting(false);
    }
  }, [loadRuns]);

  const currentStats = stats ?? demoStats;
  const currentRun = runs.find((run) => run.id === selectedRunId) || (currentStats.runId != null ? runs.find((run) => run.id === currentStats.runId) || null : null);

  const openDetailCase = useCallback((testCase: TestCase) => {
    const activeRunId = currentStats.runId ?? currentRun?.id ?? null;
    if (activeRunId === null) {
      sessionStorage.setItem('playwright-stats:live-view', JSON.stringify({
        stats: currentStats,
        testId: testCase.id,
      }));
      navigate(`/playwright-stats/detail/current/${encodeURIComponent(testCase.id)}`, {
        state: { stats: currentStats, testCase },
      });
      return;
    }

    navigate(`/playwright-stats/detail/${encodeURIComponent(String(activeRunId))}/${encodeURIComponent(testCase.id)}`, {
      state: { stats: currentStats, testCase },
    });
  }, [currentRun?.id, currentStats, navigate]);

  const generatedTime = useMemo(() => {
    try {
      return new Date(currentStats.generatedAt).toLocaleString('en-US');
    } catch {
      return currentStats.generatedAt;
    }
  }, [currentStats.generatedAt]);

  if (loading && !stats) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8f9fa' }}>
        <Card style={{ borderRadius: 12, minWidth: 340, textAlign: 'center' }}>
          <Spin size="large" />
          <div style={{ marginTop: 16, fontSize: 14, color: '#666' }}>
            Loading Playwright report statistics...
          </div>
        </Card>
      </div>
    );
  }

  const tabItems = [
    {
      key: 'overview',
      label: (
        <span><ThunderboltOutlined /> Overview</span>
      ),
      children: (
        <div>
          {/* Uncovered scopes alert */}
          {currentStats.uncoveredScopes.length > 0 && (
            <Alert
              type="warning" showIcon closable
              message={`${currentStats.uncoveredScopes.length} uncovered scopes`}
              description={`Uncovered: ${currentStats.uncoveredScopes.join(', ')}`}
              style={{ marginBottom: 20, borderRadius: 8 }}
            />
          )}

          {/* Charts row */}
          <Row gutter={[8, 16]} style={{ marginBottom: 20 }}>
            <Col xs={24} lg={8}>
              <Card title="Quality Radar" size="small" style={{ borderRadius: 12 }}>
                <CategoryRadar scores={currentStats.globalCategoryScores} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Scores by Category" size="small" style={{ borderRadius: 12 }}>
                <CategoryBarChart scores={currentStats.globalCategoryScores} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Error Type Breakdown" size="small" style={{ borderRadius: 12 }}>
                <ErrorPieChart breakdown={currentStats.errorBreakdown} />
              </Card>
            </Col>
          </Row>

          {/* Pass rate by scope */}
          <Card title="Pass Rate by Scope" size="small" style={{ borderRadius: 12, marginBottom: 20 }}>
            <PassRateChart rows={currentStats.scopeRows} />
          </Card>

          {/* Scope summary table */}
          <Card title="Scope x Quality Category Matrix" size="small" style={{ borderRadius: 12 }}>
            <ScopeTable rows={currentStats.scopeRows} />
          </Card>
        </div>
      ),
    },
    {
      key: 'cases',
      label: (
        <span><FileSearchOutlined /> Test Case Details</span>
      ),
      children: (
        <Card size="small" style={{ borderRadius: 12 }}>
          <CaseTable
            cases={currentStats.allCases.length ? currentStats.allCases : generateCasesFromRows(currentStats)}
            onOpenDetailCase={openDetailCase}
          />
        </Card>
      ),
    },
    {
      key: 'errors',
      label: (
        <span>
          <BugOutlined />
          Error Breakdown
          {currentStats.summary.failed > 0 && (
            <Badge count={currentStats.summary.failed} style={{ marginLeft: 6, fontSize: 10 }} />
          )}
        </span>
      ),
      children: <ErrorBreakdown breakdown={currentStats.errorBreakdown} onOpenDetailCase={openDetailCase} />,
    },
  ];

  const statsStatusLabel = error ? 'Sample data' : currentRun ? 'Historical run data' : currentStats.sourceName ? 'Imported file data' : 'Live data';

  return (
    <div style={{ padding: '24px', background: '#f8f9fa', minHeight: '100vh' }}>
      {error && (
        <Alert
          type="warning"
          showIcon
          message="Unable to read the live Playwright report; showing sample data"
          description={error}
          style={{ marginBottom: 20, borderRadius: 8 }}
          action={(
            <Button size="small" icon={<ReloadOutlined />} onClick={() => void loadStats()}>
              Retry
            </Button>
          )}
        />
      )}

      {/* Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end',
        marginBottom: 24, flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <Title level={3} style={{ margin: 0, fontFamily: 'Georgia, serif' }}>
            Playwright Test Statistics
          </Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
              User Management · {currentStats.summary.total} test cases · {statsStatusLabel} · generated at {generatedTime}
          </Text>
        </div>
        <Space wrap>
          <input
            ref={importInputRef}
            type="file"
            multiple
            accept=".html,.htm,.json,.md,application/json,text/html,text/markdown"
            style={{ display: 'none' }}
            onChange={handleImportFileChange}
          />
          <Button icon={<UploadOutlined />} onClick={handleImportClick} loading={importing}>
            Import
          </Button>
          <Select
            style={{ minWidth: 320 }}
            size="middle"
            placeholder={runs.length ? 'Switch historical run' : 'No historical runs available'}
            value={selectedRunId ?? undefined}
            loading={loadingRuns}
            allowClear
            options={runs.map((run) => ({
              value: run.id,
              label: `#${run.id} · ${run.sourceName} · ${new Date(run.importedAt).toLocaleString('en-US')} · ${run.stats.summary.passRate}%`,
            }))}
            onChange={(value) => {
              const nextRunId = Number(value);
              if (!Number.isNaN(nextRunId)) {
                setSelectedRunId(nextRunId);
                void loadStats(nextRunId);
              }
            }}
            onClear={() => {
              setSelectedRunId(null);
              void loadStats();
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Progress
              type="circle" percent={currentStats.summary.passRate} size={56}
              strokeColor={SCORE_COLOR(currentStats.summary.passRate)}
              format={(p) => <span style={{ fontSize: 12, fontWeight: 700 }}>{p}%</span>}
            />
            <div>
              <div style={{ fontSize: 12, color: '#888' }}>Pass Rate</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: SCORE_COLOR(currentStats.summary.passRate) }}>
                {currentStats.summary.passed}/{currentStats.summary.total}
              </div>
            </div>
            <Button icon={<ReloadOutlined />} onClick={() => void loadRuns()} loading={loadingRuns || importing}>
              Refresh
            </Button>
          </div>
        </Space>
      </div>

      {currentRun && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20, borderRadius: 8 }}
          message={`Current run #${currentRun.id}`}
          description={`${currentRun.sourceName} · ${currentRun.sourcePath} · imported at ${new Date(currentRun.importedAt).toLocaleString('en-US')}`}
        />
      )}

      {/* Summary cards */}
      <SummaryCards stats={currentStats} />

      {/* Tabs */}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        style={{ background: 'transparent' }}
      />

      <style>{`
        .row-failed td { background: #fffafa !important; }
        .row-has-error td { background: #fffef8 !important; }
        .ant-tabs-nav { margin-bottom: 16px !important; }
        .ant-card { box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
      `}</style>
    </div>
  );
};

// ─── Helper: reconstruct cases list from breakdown if allCases is empty ────
function generateCasesFromRows(stats: PlaywrightStats): TestCase[] {
  const cases: TestCase[] = [];
  for (const item of stats.errorBreakdown) {
    cases.push(...item.cases);
  }
  return cases;
}

export default PlaywrightDashboard;
