import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Row,
  Spin,
  Space,
  Tag,
  Tabs,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  BugOutlined,
  CaretRightOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  FileSearchOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  TagOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ERROR_CATEGORY_META, PlaywrightStats, TestCase } from '../../types/playwright.ts';

declare const process: {
  env: {
    REACT_APP_API_URL?: string;
  };
};

const { Title, Text, Paragraph } = Typography;
const API_BASE_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5180/api').replace(/\/$/, '');
const PLAYWRIGHT_STATS_URL = `${API_BASE_URL}/PlaywrightStats`;
const ERROR_CODE_DETAILS_URL = `${API_BASE_URL}/PlaywrightStats/errorCodeDetails`;
const LIVE_VIEW_STORAGE_KEY = 'playwright-stats:live-view';

type ErrorCodeDetailEntry = {
  errorCodeDetail: string | null;
  errorDetailPath: string | null;
};

type DetailLocationState = {
  stats?: PlaywrightStats;
  testCase?: TestCase;
};

const formatDuration = (duration: number): string => {
  if (!duration || duration <= 0) {
    return '0ms';
  }

  if (duration >= 1000) {
    return `${(duration / 1000).toFixed(2)}s`;
  }

  return `${duration}ms`;
};

const makeCaseKey = (item: TestCase | null): string => {
  if (!item) {
    return '';
  }

  return [item.scope, item.file, item.title, item.status].join('|||');
};

type StepNode = {
  title: string;
  duration?: number;
  error?: string | null;
  snippet?: string | null;
  location?: { file?: string; line?: number } | null;
  skipped?: boolean;
  steps?: StepNode[];
};

const hasErrorInSubtree = (step: StepNode): boolean => {
  if (step.error) return true;
  return step.steps?.some(hasErrorInSubtree) ?? false;
};

const StepTreeRow: React.FC<{ step: StepNode; depth: number }> = ({ step, depth }) => {
  const hasChildren = Array.isArray(step.steps) && step.steps.length > 0;
  const hasError = Boolean(step.error);
  const [expanded, setExpanded] = useState(depth === 0 || hasError || (hasChildren && hasErrorInSubtree(step)));
  const canExpand = hasChildren || hasError || Boolean(step.snippet);

  const dur = typeof step.duration === 'number'
    ? (step.duration >= 1000 ? `${(step.duration / 1000).toFixed(2)}s` : `${step.duration}ms`)
    : null;

  const borderColor = hasError ? '#f87171' : step.skipped ? '#fbbf24' : '#4ade80';
  const titleColor = hasError ? '#b91c1c' : step.skipped ? '#92400e' : '#1e293b';

  return (
    <div>
      <div
        role={canExpand ? 'button' : undefined}
        tabIndex={canExpand ? 0 : undefined}
        onClick={canExpand ? () => setExpanded((v) => !v) : undefined}
        onKeyDown={canExpand ? (e) => { if (e.key === 'Enter' || e.key === ' ') setExpanded((v) => !v); } : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 8px',
          paddingLeft: depth * 18 + 8,
          borderRadius: 4,
          marginBottom: 1,
          cursor: canExpand ? 'pointer' : 'default',
          background: hasError ? '#fff5f5' : 'transparent',
          borderLeft: `3px solid ${borderColor}`,
          userSelect: 'none',
        }}
      >
        <span style={{
          width: 12,
          fontSize: 9,
          color: '#94a3b8',
          flexShrink: 0,
          display: 'inline-flex',
          alignItems: 'center',
          transition: 'transform 0.15s',
          transform: canExpand && expanded ? 'rotate(90deg)' : 'rotate(0deg)',
        }}>
          {canExpand && <CaretRightOutlined />}
        </span>
        <span style={{
          flex: 1,
          fontSize: 13,
          color: titleColor,
          fontFamily: 'Consolas, Menlo, monospace',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          minWidth: 0,
        }}>
          {step.title}
        </span>
        {dur && (
          <span style={{
            flexShrink: 0,
            fontSize: 11,
            color: '#64748b',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            borderRadius: 4,
            padding: '1px 5px',
          }}>
            {dur}
          </span>
        )}
      </div>

      {expanded && (
        <div>
          {hasError && step.error && (
            <div style={{ paddingLeft: depth * 18 + 26, marginBottom: 4, marginTop: 2 }}>
              <pre style={{
                margin: 0,
                padding: '10px 14px',
                background: '#1a1a2e',
                borderRadius: 6,
                border: '1px solid #f87171',
                color: '#fca5a5',
                fontSize: 12,
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'Consolas, Menlo, monospace',
                maxHeight: 300,
                overflowY: 'auto',
              }}>
                {step.error}
              </pre>
            </div>
          )}
          {step.snippet && (
            <div style={{ paddingLeft: depth * 18 + 26, marginBottom: 4, marginTop: 2 }}>
              {step.location?.file && (
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 3, fontFamily: 'sans-serif' }}>
                  {step.location.file}{step.location.line != null ? `:${step.location.line}` : ''}
                </div>
              )}
              <pre style={{
                margin: 0,
                padding: '10px 14px',
                background: '#0f172a',
                borderRadius: 6,
                border: '1px solid #334155',
                color: '#e2e8f0',
                fontSize: 12,
                lineHeight: 1.7,
                whiteSpace: 'pre',
                overflowX: 'auto',
                fontFamily: 'Consolas, Menlo, monospace',
              }}>
                {step.snippet}
              </pre>
            </div>
          )}
          {!step.snippet && !hasError && step.location?.file && (
            <div style={{ paddingLeft: depth * 18 + 26, marginBottom: 2 }}>
              <span style={{ fontSize: 11, color: '#64748b', fontFamily: 'sans-serif' }}>
                {step.location.file}{step.location.line != null ? `:${step.location.line}` : ''}
              </span>
            </div>
          )}
          {hasChildren && step.steps!.map((child, i) => (
            <StepTreeRow key={i} step={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

const StepTree: React.FC<{ stepsJson: string }> = ({ stepsJson }) => {
  const steps = useMemo<StepNode[]>(() => {
    try {
      const parsed = JSON.parse(stepsJson);
      return Array.isArray(parsed) ? (parsed as StepNode[]) : [];
    } catch {
      return [];
    }
  }, [stepsJson]);

  if (steps.length === 0) {
    return <div style={{ color: '#94a3b8', fontSize: 13, padding: '16px 0', textAlign: 'center' }}>No step data available.</div>;
  }

  return (
    <div>
      {steps.map((step, i) => (
        <StepTreeRow key={i} step={step} depth={0} />
      ))}
    </div>
  );
};

const PlaywrightTestDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const { runId, testId } = useParams<{ runId: string; testId: string }>();
  const location = useLocation();
  const state = (location.state || {}) as DetailLocationState;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<PlaywrightStats | null>(state.stats || null);
  const [selectedCase, setSelectedCase] = useState<TestCase | null>(state.testCase || null);
  const [errorCodeDetailsMap, setErrorCodeDetailsMap] = useState<Record<string, ErrorCodeDetailEntry>>({});

  const loadFromRemote = useCallback(async () => {
    if (!runId || runId === 'current') {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      const headers = new Headers({ Accept: 'application/json' });
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const response = await fetch(`${PLAYWRIGHT_STATS_URL}?runId=${encodeURIComponent(runId)}`, { headers });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.message || `Failed to load run ${runId}`);
      }

      const payload = await response.json();
      const remoteStats = payload?.data || payload;
      const cases = Array.isArray(remoteStats?.allCases) ? remoteStats.allCases as TestCase[] : [];
      const current = cases.find((item) => item.id === testId) || null;

      setStats(remoteStats);
      setSelectedCase(current);

      if (!current) {
        setError(`Test case ${testId} was not found in run ${runId}.`);
      }
    } catch (loadError) {
      console.error('Failed to load Playwright detail:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Failed to load Playwright detail.');
    } finally {
      setLoading(false);
    }
  }, [runId, testId]);

  useEffect(() => {
    if (state.stats && state.testCase) {
      setStats(state.stats);
      setSelectedCase(state.testCase);
      setLoading(false);
      return;
    }

    if (runId === 'current') {
      try {
        const stored = sessionStorage.getItem(LIVE_VIEW_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as { stats?: PlaywrightStats; testId?: string };
          if (parsed?.stats) {
            setStats(parsed.stats);
            const matchedCase = parsed.stats.allCases?.find((item) => item.id === testId) || null;
            setSelectedCase(matchedCase);
            setLoading(false);
            if (!matchedCase) {
              setError(`Test case ${testId} was not found in the current view.`);
            }
            return;
          }
        }
      } catch (readError) {
        console.error('Failed to read cached Playwright live view:', readError);
      }

      setLoading(false);
      setError('No cached live testcase data is available. Return to the dashboard and open a testcase from the current view.');
      return;
    }

    void loadFromRemote();
  }, [loadFromRemote, runId, state.stats, state.testCase, testId]);

  useEffect(() => {
    if (!runId || runId === 'current') {
      return;
    }

    const token = localStorage.getItem('token');
    const headers = new Headers({ Accept: 'application/json' });
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    void fetch(`${ERROR_CODE_DETAILS_URL}?runId=${encodeURIComponent(runId)}`, { headers })
      .then((res) => res.ok ? res.json() : null)
      .then((data: unknown) => {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          setErrorCodeDetailsMap(data as Record<string, ErrorCodeDetailEntry>);
        }
      })
      .catch(() => {});
  }, [runId]);

  const relatedCases = useMemo(() => {
    if (!stats || !selectedCase) {
      return [] as TestCase[];
    }

    return stats.allCases
      .filter((item) => item.id !== selectedCase.id)
      .filter((item) => item.scope === selectedCase.scope || item.errorCategory === selectedCase.errorCategory)
      .slice(0, 6);
  }, [selectedCase, stats]);

  const errorCodeDetailEntry = selectedCase ? (errorCodeDetailsMap[selectedCase.id] ?? null) : null;
  const effectiveErrorCodeDetail = errorCodeDetailEntry?.errorCodeDetail || selectedCase?.errorCodeDetail;
  const effectiveErrorDetailPath = errorCodeDetailEntry?.errorDetailPath || selectedCase?.errorDetailPath;

  const categoryMeta = selectedCase?.errorCategory ? ERROR_CATEGORY_META[selectedCase.errorCategory] : null;
  const totalAttachmentCount = selectedCase?.attachments?.length || 0;
  const primaryAttachment = selectedCase?.attachments?.find((item) => item.path === selectedCase.primaryErrorAttachmentPath) || selectedCase?.attachments?.[0] || null;

  const openCase = useCallback((item: TestCase) => {
    if (!runId) {
      return;
    }

    navigate(`/playwright-stats/detail/${encodeURIComponent(runId)}/${encodeURIComponent(item.id)}`, {
      state: { stats, testCase: item },
    });
  }, [navigate, runId, stats]);

  const goBack = useCallback(() => {
    navigate('/playwright-stats');
  }, [navigate]);

  if (loading && !selectedCase) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(180deg, #f8f9fb 0%, #f3f6fb 100%)' }}>
        <Card style={{ minWidth: 360, borderRadius: 16, textAlign: 'center', boxShadow: '0 18px 45px rgba(15, 23, 42, 0.08)' }}>
          <Spin size="large" />
          <div style={{ marginTop: 16, color: '#475569' }}>Loading testcase detail...</div>
        </Card>
      </div>
    );
  }

  if (error && !selectedCase) {
    return (
      <div style={{ minHeight: '100vh', padding: 24, background: 'linear-gradient(180deg, #f8f9fb 0%, #f3f6fb 100%)' }}>
        <Button icon={<ArrowLeftOutlined />} onClick={goBack} style={{ marginBottom: 16 }}>Back to dashboard</Button>
        <Alert
          type="error"
          showIcon
          message="Unable to load testcase detail"
          description={error}
          style={{ borderRadius: 12 }}
          action={<Button size="small" icon={<ReloadOutlined />} onClick={() => void loadFromRemote()}>Retry</Button>}
        />
      </div>
    );
  }

  if (!selectedCase) {
    return null;
  }

  const summaryStats = [
    {
      label: 'Run',
      value: stats?.runId != null ? `#${stats.runId}` : runId || '-',
      color: '#185FA5',
      icon: <FileSearchOutlined />,
    },
    {
      label: 'Duration',
      value: formatDuration(selectedCase.duration),
      color: '#3B6D11',
      icon: <ClockCircleOutlined />,
    },
    {
      label: 'Retries',
      value: String(selectedCase.retries),
      color: '#BA7517',
      icon: <BugOutlined />,
    },
    {
      label: 'Attachments',
      value: String(totalAttachmentCount),
      color: '#534AB7',
      icon: <SafetyCertificateOutlined />,
    },
  ];

  const tabItems = [
    {
      key: 'overview',
      label: 'Overview',
      children: (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={15}>
            <Card
              title="Error Summary"
              extra={categoryMeta ? <Tag color={categoryMeta.color}>{categoryMeta.label}</Tag> : <Tag>Unclassified</Tag>}
              style={{ borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }}
            >
              <Paragraph style={{ marginBottom: 12, color: '#475569' }}>
                {selectedCase.title}
              </Paragraph>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>Error Message</div>
                  <pre style={{
                    margin: 0,
                    padding: 16,
                    borderRadius: 12,
                    background: '#fff1f2',
                    border: '1px solid #fecdd3',
                    color: '#9f1239',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    lineHeight: 1.65,
                    fontSize: 12,
                    fontFamily: 'Consolas, Menlo, Monaco, monospace',
                  }}>
                    {selectedCase.errorMessage || 'No error message captured.'}
                  </pre>
                </div>

                <div>
                  <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>Test Steps</div>
                  <div style={{
                    padding: 12,
                    borderRadius: 12,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    minHeight: 140,
                  }}>
                    {effectiveErrorCodeDetail?.trim().startsWith('[') ? (
                      <StepTree stepsJson={effectiveErrorCodeDetail} />
                    ) : (
                      <pre style={{
                        margin: 0,
                        color: '#0f172a',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        lineHeight: 1.65,
                        fontSize: 12,
                        fontFamily: 'Consolas, Menlo, Monaco, monospace',
                      }}>
                        {effectiveErrorCodeDetail || selectedCase.errorDetail || selectedCase.errorMessage || 'No step data available.'}
                      </pre>
                    )}
                  </div>
                  {effectiveErrorDetailPath && (
                    <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                      Detail source: {effectiveErrorDetailPath}
                    </Text>
                  )}
                </div>
              </div>
            </Card>
          </Col>

          <Col xs={24} lg={9}>
            <Card
              title="Test Metadata"
              style={{ borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }}
            >
              <Descriptions column={1} size="small" colon={false} labelStyle={{ color: '#64748b', width: 108 }} contentStyle={{ fontWeight: 600 }}>
                <Descriptions.Item label="Title">{selectedCase.title}</Descriptions.Item>
                <Descriptions.Item label="File">{selectedCase.file || '-'}</Descriptions.Item>
                <Descriptions.Item label="Scope">{selectedCase.scope}</Descriptions.Item>
                <Descriptions.Item label="Status">
                  <Tag color={selectedCase.status === 'failed' ? 'red' : selectedCase.status === 'passed' ? 'green' : 'orange'}>
                    {selectedCase.status}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Error Category">
                  {selectedCase.errorCategory ? <Tag color={categoryMeta?.color}>{selectedCase.errorCategory}</Tag> : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Test ID">
                  <Text code copyable>{selectedCase.id}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Source Run">
                  <Text code copyable>{stats?.runId != null ? `#${stats.runId}` : (runId || '-')}</Text>
                </Descriptions.Item>
              </Descriptions>
            </Card>

            <Card
              title="Quick Stats"
              style={{ marginTop: 16, borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }}
            >
              <Row gutter={[12, 12]}>
                {summaryStats.map((item) => (
                  <Col span={12} key={item.label}>
                    <div style={{ padding: 14, borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: item.color }}>{item.icon}</span>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 700, color: item.color, lineHeight: 1.1 }}>
                        {item.value}
                      </div>
                    </div>
                  </Col>
                ))}
              </Row>
            </Card>
          </Col>
        </Row>
      ),
    },
    {
      key: 'attachments',
      label: 'Attachments',
      children: (
        <Card style={{ borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }}>
          {selectedCase.attachments && selectedCase.attachments.length > 0 ? (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {selectedCase.attachments.map((attachment) => {
                const isPrimary = primaryAttachment && attachment.path === primaryAttachment.path && attachment.name === primaryAttachment.name;
                return (
                  <div key={`${attachment.path}-${attachment.name}`} style={{ padding: 14, borderRadius: 12, background: isPrimary ? '#f8fafc' : '#ffffff', border: `1px solid ${isPrimary ? '#cbd5e1' : '#e2e8f0'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {attachment.name || '(Unnamed attachment)'}
                          {isPrimary && <Tag color="blue" style={{ marginLeft: 8 }}>Primary</Tag>}
                        </div>
                        <div style={{ marginTop: 4, fontSize: 12, color: '#64748b', wordBreak: 'break-word' }}>
                          {attachment.path}
                        </div>
                      </div>
                      <Tag style={{ margin: 0 }}>{attachment.contentType || 'unknown'}</Tag>
                    </div>
                  </div>
                );
              })}
            </Space>
          ) : (
            <Alert
              type="info"
              showIcon
              message="No attachments available"
              description="This testcase does not contain attachment data in the stored run payload."
              style={{ borderRadius: 12 }}
            />
          )}
        </Card>
      ),
    },
    {
      key: 'related',
      label: 'Related Cases',
      children: (
        <Card style={{ borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }}>
          {relatedCases.length > 0 ? (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {relatedCases.map((item) => (
                <button
                  key={makeCaseKey(item) || item.id}
                  type="button"
                  onClick={() => openCase(item)}
                  style={{
                    appearance: 'none',
                    border: '1px solid #e2e8f0',
                    background: '#fff',
                    borderRadius: 12,
                    padding: 14,
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{item.title}</div>
                      <div style={{ marginTop: 4, fontSize: 12, color: '#64748b' }}>{item.file || '-'}</div>
                    </div>
                    <Tag color={item.status === 'failed' ? 'red' : 'default'}>{item.status}</Tag>
                  </div>
                  <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Tag>{item.scope}</Tag>
                    {item.errorCategory && <Tag color={ERROR_CATEGORY_META[item.errorCategory].color}>{item.errorCategory}</Tag>}
                    <Tag icon={<ClockCircleOutlined />}>{formatDuration(item.duration)}</Tag>
                  </div>
                </button>
              ))}
            </Space>
          ) : (
            <Alert
              type="success"
              showIcon
              message="No related cases"
              description="There are no nearby failures in the same scope or category."
              style={{ borderRadius: 12 }}
            />
          )}
        </Card>
      ),
    },
  ];

  return (
    <div style={{ minHeight: '100vh', padding: 24, background: 'linear-gradient(180deg, #f8f9fb 0%, #eef2f7 100%)' }}>
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <Button icon={<ArrowLeftOutlined />} onClick={goBack} style={{ marginBottom: 12 }}>Back to dashboard</Button>
              <Title level={3} style={{ margin: 0, color: '#0f172a' }}>
                Playwright testcase detail
              </Title>
              <Text type="secondary">
                {stats?.sourceName || 'Playwright run'} · {stats?.sourcePath || 'stored testcase data'}
              </Text>
            </div>

            <Space wrap>
              <Button icon={<ReloadOutlined />} onClick={() => void loadFromRemote()} loading={loading}>
                Refresh
              </Button>
              <Button icon={<CopyOutlined />} onClick={() => navigator.clipboard.writeText(selectedCase.id)}>
                Copy test id
              </Button>
            </Space>
          </div>

          {error && (
            <Alert
              type="warning"
              showIcon
              message="Detail loaded with fallback data"
              description={error}
              style={{ borderRadius: 12 }}
              action={<Button size="small" onClick={() => void loadFromRemote()}>Retry</Button>}
            />
          )}

          <Row gutter={[16, 16]}>
            {summaryStats.map((item) => (
              <Col xs={12} md={6} key={item.label}>
                <Card style={{ borderRadius: 16, boxShadow: '0 12px 40px rgba(15, 23, 42, 0.06)' }} bodyStyle={{ padding: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: item.color }}>{item.icon}</span>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 26, fontWeight: 700, color: item.color, lineHeight: 1.1 }}>
                        {item.value}
                      </div>
                    </div>
                    <Tag style={{ margin: 0 }} color={selectedCase.status === 'failed' ? 'red' : selectedCase.status === 'passed' ? 'green' : 'orange'}>
                      {selectedCase.status}
                    </Tag>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          <Card
            style={{ borderRadius: 20, boxShadow: '0 16px 50px rgba(15, 23, 42, 0.08)' }}
            bodyStyle={{ padding: 20 }}
          >
            <Tabs items={tabItems} />
          </Card>
        </Space>
      </div>
    </div>
  );
};

export default PlaywrightTestDetailPage;
