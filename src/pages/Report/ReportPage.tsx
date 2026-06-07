import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { Bot, Database, FileCode2, MessageSquareText, Tags } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import schemaGherkinService from '../../services/schemaGherkinService.ts';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';

interface ConvertCodeLike {
  id?: string | number;
  specificationId?: string | number;
  aiMode?: string;
  prompt?: string;
  gherkinCode?: string;
  convertedCode?: string;
  createdAt?: string;
}

interface MappingLike {
  convertedcodesId?: string | number;
  ConvertCodesId?: string | number;
  convertCodeId?: string | number;
  specificationId?: string | number;
  schemaId?: string | number;
  gherkinId?: string | number;
}

interface EnrichedConvertCode {
  id: string;
  specificationId: string | null;
  aiMode: string;
  prompt: string;
  promptNormalized: string;
  convertedCodePreview: string;
  createdAt?: string;
  markedCount: number;
}

interface GroupedMetric {
  key: string;
  label: string;
  recordCount: number;
  markedCount: number;
}

interface DetailState {
  title: string;
  records: EnrichedConvertCode[];
}

type SortField = 'id' | 'aiMode' | 'prompt';
type SortOrder = 'asc' | 'desc';

const CHART_COLORS = ['#0f766e', '#0369a1', '#7c3aed', '#ea580c', '#be123c', '#15803d', '#0ea5e9', '#f59e0b'];

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';
const round2 = (value: number): number => Math.round(value * 100) / 100;

const normalizeId = (id: string | number | undefined | null): string | null => {
  if (id === undefined || id === null) {
    return null;
  }
  return String(id);
};

const normalizeConvertCodeList = (raw: any): ConvertCodeLike[] => {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return raw.data;
  }
  return [];
};

const shorten = (value: string, max = 32): string => {
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max)}...`;
};

const metricLabel = (value?: string): string => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : '(Empty)';
};

const normalizePromptForGrouping = (value: string): string => {
  if (!value || value === '(Empty)') {
    return '(empty)';
  }

  const withoutPunctuation = value
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return withoutPunctuation || '(empty)';
};

const getMappingConvertCodeId = (mapping: MappingLike): string | null => {
  return (
    normalizeId(mapping.convertedcodesId) ||
    normalizeId(mapping.ConvertCodesId) ||
    normalizeId(mapping.convertCodeId)
  );
};

const countMappingGroups = (mappings: MappingLike[]): number => {
  if (mappings.length === 0) {
    return 0;
  }

  const schemaToGherkins = new Map<string, Set<string>>();
  const gherkinToSchemas = new Map<string, Set<string>>();

  mappings.forEach((mapping) => {
    const schemaId = normalizeId(mapping.schemaId);
    const gherkinId = normalizeId(mapping.gherkinId);
    if (!schemaId || !gherkinId) {
      return;
    }

    if (!schemaToGherkins.has(schemaId)) {
      schemaToGherkins.set(schemaId, new Set<string>());
    }
    schemaToGherkins.get(schemaId)!.add(gherkinId);

    if (!gherkinToSchemas.has(gherkinId)) {
      gherkinToSchemas.set(gherkinId, new Set<string>());
    }
    gherkinToSchemas.get(gherkinId)!.add(schemaId);
  });

  const visitedSchemas = new Set<string>();
  const visitedGherkins = new Set<string>();
  let groups = 0;

  schemaToGherkins.forEach((_, startSchemaId) => {
    if (visitedSchemas.has(startSchemaId)) {
      return;
    }

    groups += 1;
    const schemaStack = [startSchemaId];
    const gherkinStack: string[] = [];

    while (schemaStack.length > 0 || gherkinStack.length > 0) {
      const nextSchemaId = schemaStack.pop();
      if (nextSchemaId && !visitedSchemas.has(nextSchemaId)) {
        visitedSchemas.add(nextSchemaId);
        const linkedGherkins = schemaToGherkins.get(nextSchemaId) || new Set<string>();
        linkedGherkins.forEach((linkedGherkinId) => {
          if (!visitedGherkins.has(linkedGherkinId)) {
            gherkinStack.push(linkedGherkinId);
          }
        });
      }

      const nextGherkinId = gherkinStack.pop();
      if (nextGherkinId && !visitedGherkins.has(nextGherkinId)) {
        visitedGherkins.add(nextGherkinId);
        const linkedSchemas = gherkinToSchemas.get(nextGherkinId) || new Set<string>();
        linkedSchemas.forEach((linkedSchemaId) => {
          if (!visitedSchemas.has(linkedSchemaId)) {
            schemaStack.push(linkedSchemaId);
          }
        });
      }
    }
  });

  return groups;
};

const StatCard = ({
  title,
  value,
  icon,
  subtitle,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  subtitle: string;
}) => (
  <Paper elevation={1} sx={{ p: 2.5, borderRadius: 2, minHeight: 120 }}>
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
      <Box>
        <Typography variant="body2" color="text.secondary">
          {title}
        </Typography>
        <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2, mt: 0.5 }}>
          {value.toLocaleString()}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {subtitle}
        </Typography>
      </Box>
      <Box
        sx={{
          width: 40,
          height: 40,
          borderRadius: 2,
          bgcolor: '#ecfeff',
          color: '#0f766e',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </Box>
    </Stack>
  </Paper>
);

const ReportPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [records, setRecords] = useState<EnrichedConvertCode[]>([]);
  const [specifications, setSpecifications] = useState<ZNotationCode[]>([]);
  const [selectedSpecificationId, setSelectedSpecificationId] = useState<string>('all');
  const [detailState, setDetailState] = useState<DetailState>({ title: 'Detail List', records: [] });
  const [sortField, setSortField] = useState<SortField>('id');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [disabledAiModeKeys, setDisabledAiModeKeys] = useState<string[]>([]);
  const [disabledPromptKeys, setDisabledPromptKeys] = useState<string[]>([]);
  const [disabledSemanticKeys, setDisabledSemanticKeys] = useState<string[]>([]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError('');

      try {
        const token = localStorage.getItem('token');
        const headers = new Headers({ Accept: 'application/json' });
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }

        const convertCodeUrl = `${API_BASE_URL}/ConvertCode?pageNumber=1&pageSize=5000`;
        const [convertCodeResponse, mappingsResponse, specificationResponse] = await Promise.all([
          fetch(convertCodeUrl, { headers }),
          schemaGherkinService.getSchemaGherkins(),
          specificationService.getSpecifications(),
        ]);

        const convertCodeRaw = await convertCodeResponse.json();
        const convertCodes = normalizeConvertCodeList(convertCodeRaw);
        const allMappings = (mappingsResponse.success ? mappingsResponse.data : []) || [];
        const mappingArray = (Array.isArray(allMappings) ? allMappings : [allMappings]) as MappingLike[];
        const specificationList =
          specificationResponse.success && specificationResponse.data
            ? (Array.isArray(specificationResponse.data)
                ? specificationResponse.data
                : [specificationResponse.data])
            : [];
        setSpecifications(specificationList);

        const mappingsByConvertCode = new Map<string, MappingLike[]>();
        mappingArray.forEach((mapping) => {
          const convertCodeId = getMappingConvertCodeId(mapping);
          if (!convertCodeId) {
            return;
          }
          if (!mappingsByConvertCode.has(convertCodeId)) {
            mappingsByConvertCode.set(convertCodeId, []);
          }
          mappingsByConvertCode.get(convertCodeId)!.push(mapping);
        });

        const enriched = convertCodes
          .map((item) => {
            const id = normalizeId(item.id);
            if (!id) {
              return null;
            }

            const preview = String(item.gherkinCode || item.convertedCode || '');
            const prompt = metricLabel(item.prompt);
            return {
              id,
              specificationId: normalizeId(item.specificationId),
              aiMode: metricLabel(item.aiMode),
              prompt,
              promptNormalized: normalizePromptForGrouping(prompt),
              convertedCodePreview: shorten(preview || '(Empty ConvertedCode)', 120),
              createdAt: item.createdAt,
              markedCount: countMappingGroups(mappingsByConvertCode.get(id) || []),
            } as EnrichedConvertCode;
          })
          .filter((item): item is EnrichedConvertCode => item !== null);

        setRecords(enriched);
        setDetailState({
          title: 'All ConvertedCodes',
          records: [...enriched].sort((a, b) => b.markedCount - a.markedCount),
        });
      } catch (loadError) {
        console.error('Failed to load report data:', loadError);
        setError('Failed to load report data.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const filteredRecords = useMemo(() => {
    if (selectedSpecificationId === 'all') {
      return records;
    }
    return records.filter((record: any) => record.specificationId === selectedSpecificationId);
  }, [records, selectedSpecificationId]);

  useEffect(() => {
    setDetailState({
      title:
        selectedSpecificationId === 'all'
          ? 'All ConvertedCodes'
          : `Specification #${selectedSpecificationId} ConvertedCodes`,
      records: [...filteredRecords].sort((a, b) => b.markedCount - a.markedCount),
    });
  }, [filteredRecords, selectedSpecificationId]);

  const aiModeStats = useMemo<GroupedMetric[]>(() => {
    const grouped = new Map<string, GroupedMetric>();
    filteredRecords.forEach((record) => {
      const key = record.aiMode;
      if (!grouped.has(key)) {
        grouped.set(key, { key, label: key, recordCount: 0, markedCount: 0 });
      }
      const current = grouped.get(key)!;
      current.recordCount += 1;
      current.markedCount += record.markedCount;
    });

    return [...grouped.values()].sort((a, b) => b.markedCount - a.markedCount);
  }, [filteredRecords]);

  const promptStats = useMemo<GroupedMetric[]>(() => {
    const grouped = new Map<string, GroupedMetric>();
    filteredRecords.forEach((record) => {
      const key = record.promptNormalized;
      if (!grouped.has(key)) {
        grouped.set(key, { key, label: key, recordCount: 0, markedCount: 0 });
      }
      const current = grouped.get(key)!;
      current.recordCount += 1;
      current.markedCount += record.markedCount;
    });

    return [...grouped.values()].sort((a, b) => b.markedCount - a.markedCount);
  }, [filteredRecords]);

  const semanticSourceRecords = useMemo(() => {
    return filteredRecords.filter((record) => !disabledPromptKeys.includes(record.promptNormalized));
  }, [filteredRecords, disabledPromptKeys]);

  const semanticAiModeStats = useMemo<GroupedMetric[]>(() => {
    const grouped = new Map<string, GroupedMetric>();
    semanticSourceRecords.forEach((record) => {
      const key = record.aiMode;
      if (!grouped.has(key)) {
        grouped.set(key, { key, label: key, recordCount: 0, markedCount: 0 });
      }
      const current = grouped.get(key)!;
      current.recordCount += 1;
      current.markedCount += record.markedCount;
    });

    return [...grouped.values()].sort((a, b) => b.markedCount - a.markedCount);
  }, [semanticSourceRecords]);

  const semanticIntegrityStats = useMemo(() => {
    return semanticAiModeStats
      .map((item) => {
        const expectedMapping = item.recordCount * 10;
        const semanticIntegrityRatio = expectedMapping > 0 ? item.markedCount / expectedMapping : 0;
        return {
          key: item.key,
          label: item.label,
          shortLabel: shorten(item.label, 18),
          totalMappingCount: item.markedCount,
          expectedMapping,
          recordCount: item.recordCount,
          semanticIntegrityRatio,
          semanticIntegrityPct: round2(semanticIntegrityRatio * 100),
        };
      })
      .sort((a, b) => b.semanticIntegrityRatio - a.semanticIntegrityRatio);
  }, [semanticAiModeStats]);

  const totalMarked = useMemo(
    () => filteredRecords.reduce((sum, record) => sum + record.markedCount, 0),
    [filteredRecords]
  );

  const aiModeChartData = useMemo(
    () => aiModeStats
      .filter((item) => !disabledAiModeKeys.includes(item.key))
      .slice(0, 8)
      .map((item) => ({ ...item, shortLabel: shorten(item.label, 20) })),
    [aiModeStats, disabledAiModeKeys]
  );

  const promptChartData = useMemo(
    () => promptStats
      .filter((item) => !disabledPromptKeys.includes(item.key))
      .slice(0, 8)
      .map((item) => ({ ...item, shortLabel: shorten(item.label, 20), chipLabel: shorten(item.label, 14) })),
    [promptStats, disabledPromptKeys]
  );

  const semanticIntegrityChartData = useMemo(
    () => semanticIntegrityStats
      .filter((item) => !disabledSemanticKeys.includes(item.key))
      .slice(0, 12),
    [semanticIntegrityStats, disabledSemanticKeys]
  );

  useEffect(() => {
    const currentKeys = new Set(aiModeStats.map((item) => item.key));
    setDisabledAiModeKeys((prev) => prev.filter((key) => currentKeys.has(key)));
  }, [aiModeStats]);

  useEffect(() => {
    const currentKeys = new Set(semanticAiModeStats.map((item) => item.key));
    setDisabledSemanticKeys((prev) => prev.filter((key) => currentKeys.has(key)));
  }, [semanticAiModeStats]);

  useEffect(() => {
    const currentKeys = new Set(promptStats.map((item) => item.key));
    setDisabledPromptKeys((prev) => prev.filter((key) => currentKeys.has(key)));
  }, [promptStats]);

  const sortedDetailRecords = useMemo(() => {
    const getIdValue = (value: string): number | string => {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? value : parsed;
    };

    return [...detailState.records].sort((a, b) => {
      let compareResult = 0;

      if (sortField === 'id') {
        const left = getIdValue(a.id);
        const right = getIdValue(b.id);
        if (typeof left === 'number' && typeof right === 'number') {
          compareResult = left - right;
        } else {
          compareResult = String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' });
        }
      }

      if (sortField === 'aiMode') {
        compareResult = a.aiMode.localeCompare(b.aiMode, undefined, { sensitivity: 'base' });
      }

      if (sortField === 'prompt') {
        compareResult = a.prompt.localeCompare(b.prompt, undefined, { sensitivity: 'base' });
      }

      return sortOrder === 'asc' ? compareResult : -compareResult;
    });
  }, [detailState.records, sortField, sortOrder]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortField(field);
    setSortOrder('asc');
  };

  const openAiModeDetail = (key: string) => {
    const filtered = filteredRecords.filter((record) => record.aiMode === key);
    setDetailState({
      title: `AIMode: ${key}`,
      records: filtered.sort((a, b) => b.markedCount - a.markedCount),
    });
  };

  const openPromptDetail = (key: string) => {
    const filtered = filteredRecords.filter((record) => record.promptNormalized === key);
    setDetailState({
      title: `Prompt(normalized): ${shorten(key, 80)}`,
      records: filtered.sort((a, b) => b.markedCount - a.markedCount),
    });
  };

  const openSemanticAiModeDetail = (key: string) => {
    const filtered = semanticSourceRecords.filter((record) => record.aiMode === key);
    setDetailState({
      title: `Semantic Integrity AIMode: ${key}`,
      records: filtered.sort((a, b) => b.markedCount - a.markedCount),
    });
  };

  const toggleAiModeMetric = (key: string) => {
    setDisabledAiModeKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const togglePromptMetric = (key: string) => {
    setDisabledPromptKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const toggleSemanticMetric = (key: string) => {
    setDisabledSemanticKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" alignItems="center" spacing={1.2} sx={{ mb: 2 }}>
        <Tags size={22} color="#0f766e" />
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          Marked Data Report
        </Typography>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
        Compare mapping groups by AIMode, by prompt, and semantic integrity by AIMode. Click indicators to hide/show metrics.
      </Typography>

      <Box sx={{ mb: 2, maxWidth: 420 }}>
        <Autocomplete
          size="small"
          options={[{ id: 'all', name: 'All Specifications' }, ...specifications.map((item) => ({ id: String(item.id), name: item.name || `Specification #${item.id}` }))]}
          value={
            selectedSpecificationId === 'all'
              ? { id: 'all', name: 'All Specifications' }
              : {
                  id: selectedSpecificationId,
                  name:
                    specifications.find((item) => String(item.id) === selectedSpecificationId)?.name ||
                    `Specification #${selectedSpecificationId}`,
                }
          }
          onChange={(_, value) => setSelectedSpecificationId(value?.id || 'all')}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          getOptionLabel={(option) => option.name}
          renderInput={(params) => <TextField {...params} label="Specification" placeholder="Switch report scope" />}
        />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Paper sx={{ p: 4, display: 'flex', justifyContent: 'center' }}>
          <CircularProgress />
        </Paper>
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(4, minmax(0, 1fr))' },
              gap: 1.5,
              mb: 2,
            }}
          >
            <StatCard title="Total Mapping Groups" value={totalMarked} subtitle="All grouped mappings" icon={<Tags size={20} />} />
            <StatCard title="AIMode Count" value={aiModeStats.length} subtitle="Distinct AI modes" icon={<Bot size={20} />} />
            <StatCard title="Prompt Count" value={promptStats.length} subtitle="Distinct prompts" icon={<MessageSquareText size={20} />} />
            <StatCard title="ConvertedCodes" value={filteredRecords.length} subtitle="Total converted code records" icon={<Database size={20} />} />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'repeat(3, minmax(0, 1fr))' },
              gap: 1.5,
              mb: 2,
            }}
          >
            <Paper sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                AIMode Comparison
              </Typography>
              <Box sx={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={aiModeChartData}
                      dataKey="markedCount"
                      nameKey="shortLabel"
                      outerRadius={98}
                      onClick={(payload: any) => openAiModeDetail(payload?.payload?.key || '')}
                    >
                      {aiModeChartData.map((entry, index) => (
                        <Cell key={entry.key} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
              <Stack direction="row" spacing={0.8} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
                {aiModeStats.map((item) => {
                  const active = !disabledAiModeKeys.includes(item.key);
                  return (
                    <Chip
                      key={item.key}
                      size="small"
                      label={`${shorten(item.label, 16)} (${item.markedCount})`}
                      clickable
                      onClick={() => toggleAiModeMetric(item.key)}
                      color={active ? 'primary' : 'default'}
                      variant={active ? 'filled' : 'outlined'}
                    />
                  );
                })}
              </Stack>
            </Paper>

            <Paper sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                Prompt Comparison
              </Typography>
              <Box sx={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={promptChartData}
                      dataKey="markedCount"
                      nameKey="shortLabel"
                      outerRadius={98}
                      onClick={(payload: any) => openPromptDetail(payload?.payload?.key || '')}
                    >
                      {promptChartData.map((entry, index) => (
                        <Cell key={entry.key} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
              <Box
                sx={{
                  mt: 1,
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
                  gap: 0.8,
                }}
              >
                {promptStats.slice(0, 8).map((item) => {
                  const active = !disabledPromptKeys.includes(item.key);
                  return (
                    <Chip
                      key={item.key}
                      size="small"
                      label={`${shorten(item.label, 14)} (${item.markedCount})`}
                      clickable
                      onClick={() => togglePromptMetric(item.key)}
                      color={active ? 'primary' : 'default'}
                      variant={active ? 'filled' : 'outlined'}
                      sx={{ justifyContent: 'flex-start' }}
                    />
                  );
                })}
              </Box>
            </Paper>

            <Paper sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                Semantic Integrity
              </Typography>
              <Box sx={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                  <BarChart data={semanticIntegrityChartData}>
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 12 }} interval={0} angle={-30} textAnchor="end" height={60} />
                    <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
                    <RechartsTooltip
                      wrapperStyle={{ maxWidth: 320, overflowX: 'hidden' }}
                      contentStyle={{ whiteSpace: 'normal', wordBreak: 'break-word', overflowX: 'hidden' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }

                        const item = payload[0]?.payload;
                        return (
                          <Paper sx={{ p: 1, maxWidth: 320 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                              {item?.label || '-'}
                            </Typography>
                            <Typography variant="caption" display="block">
                              Semantic integrity: {item?.semanticIntegrityPct ?? 0}%
                            </Typography>
                            <Typography variant="caption" display="block">
                              Total mapping: {item?.totalMappingCount ?? 0}
                            </Typography>
                            <Typography variant="caption" display="block">
                              Records: {item?.recordCount ?? 0}
                            </Typography>
                            <Typography variant="caption" display="block">
                              Formula: mapping / (records * 10)
                            </Typography>
                          </Paper>
                        );
                      }}
                    />
                    <Bar
                      dataKey="semanticIntegrityPct"
                      fill="#0f766e"
                      radius={[6, 6, 0, 0]}
                      onClick={(payload: any) => openSemanticAiModeDetail(payload?.payload?.key || '')}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
              <Stack direction="row" spacing={0.8} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
                {semanticIntegrityStats.map((item) => {
                  const active = !disabledSemanticKeys.includes(item.key);
                  return (
                    <Chip
                      key={item.key}
                      size="small"
                      label={`${shorten(item.label, 16)} (${item.semanticIntegrityPct}%)`}
                      clickable
                      onClick={() => toggleSemanticMetric(item.key)}
                      color={active ? 'primary' : 'default'}
                      variant={active ? 'filled' : 'outlined'}
                    />
                  );
                })}
              </Stack>
            </Paper>
          </Box>

          <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <FileCode2 size={18} color="#0f766e" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {detailState.title}
                </Typography>
              </Stack>
              <Chip size="small" label={`${detailState.records.length} records`} />
            </Box>
            <Divider />
            <TableContainer sx={{ maxHeight: 420 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sortDirection={sortField === 'id' ? sortOrder : false}>
                      <TableSortLabel
                        active={sortField === 'id'}
                        direction={sortField === 'id' ? sortOrder : 'asc'}
                        onClick={() => handleSort('id')}
                      >
                        ID
                      </TableSortLabel>
                    </TableCell>
                    <TableCell sortDirection={sortField === 'aiMode' ? sortOrder : false}>
                      <TableSortLabel
                        active={sortField === 'aiMode'}
                        direction={sortField === 'aiMode' ? sortOrder : 'asc'}
                        onClick={() => handleSort('aiMode')}
                      >
                        AIMode
                      </TableSortLabel>
                    </TableCell>
                    <TableCell sortDirection={sortField === 'prompt' ? sortOrder : false}>
                      <TableSortLabel
                        active={sortField === 'prompt'}
                        direction={sortField === 'prompt' ? sortOrder : 'asc'}
                        onClick={() => handleSort('prompt')}
                      >
                        Prompt
                      </TableSortLabel>
                    </TableCell>
                    <TableCell align="right">Mapping Groups</TableCell>
                    <TableCell>ConvertedCode Preview</TableCell>
                    <TableCell align="center">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedDetailRecords.map((record) => (
                    <TableRow key={record.id} hover>
                      <TableCell>#{record.id}</TableCell>
                      <TableCell>{record.aiMode}</TableCell>
                      <TableCell>
                        <Tooltip title={record.prompt} placement="top-start">
                          <span>{shorten(record.prompt, 36)}</span>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right">{record.markedCount}</TableCell>
                      <TableCell>
                        <Tooltip title={record.convertedCodePreview} placement="top-start">
                          <span>{shorten(record.convertedCodePreview, 68)}</span>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="center">
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => navigate(`/report/detail/${record.id}`)}
                          sx={{ textTransform: 'none' }}
                        >
                          Detail
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {sortedDetailRecords.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                          No detail data.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}
    </Box>
  );
};

export default ReportPage;
