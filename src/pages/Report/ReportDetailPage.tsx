import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { ArrowLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import schemaGherkinService from '../../services/schemaGherkinService.ts';
import { gherkinService, Gherkin } from '../../services/gherkinService.ts';
import { schemaService, Schema } from '../../services/schemaService.ts';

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
  id?: string | number;
  schemaId?: string | number;
  gherkinId?: string | number;
  displayOrder?: number;
  matchedAt?: string;
  matchedBy?: string;
  description?: string;
  convertedcodesId?: string | number;
  ConvertCodesId?: string | number;
  convertCodeId?: string | number;
}

interface MappingRow {
  id: string;
  displayOrder: number;
  schemaId: string;
  schemaName: string;
  gherkinId: string;
  gherkinName: string;
  description: string;
  matchedBy: string;
  matchedAt: string;
}

interface GroupedMappingDisplay {
  displayOrder: number;
  schemaIds: string[];
  gherkinIds: string[];
  pairs: MappingRow[];
  relationType: RelationType;
}

interface SchemaRow {
  id: string;
  name: string;
  description: string;
}

enum RelationType {
  ONE_TO_ONE = '1:1',
  ONE_TO_MANY = '1:N',
  MANY_TO_ONE = 'N:1',
  MANY_TO_MANY = 'M:N',
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';

const normalizeId = (id: string | number | undefined | null): string | null => {
  if (id === undefined || id === null) {
    return null;
  }
  return String(id);
};

const getMappingConvertCodeId = (mapping: MappingLike): string | null => {
  return (
    normalizeId(mapping.convertedcodesId) ||
    normalizeId(mapping.ConvertCodesId) ||
    normalizeId(mapping.convertCodeId)
  );
};

const normalizeList = (raw: any): any[] => {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return raw.data;
  }
  if (raw && typeof raw === 'object') {
    return [raw];
  }
  return [];
};

const ReportDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<ConvertCodeLike | null>(null);
  const [mappingRows, setMappingRows] = useState<MappingRow[]>([]);
  const [schemaRows, setSchemaRows] = useState<SchemaRow[]>([]);

  useEffect(() => {
    const loadDetail = async () => {
      if (!id) {
        setError('Invalid convert code id.');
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

        const convertCodeResponse = await fetch(`${API_BASE_URL}/ConvertCode/${id}`, { headers });
        const convertCodeRaw = await convertCodeResponse.json();
        const convertCodeRecord = convertCodeRaw?.data || convertCodeRaw;
        setRecord(convertCodeRecord);

        const [mappingResponse, gherkinResponse] = await Promise.all([
          schemaGherkinService.getSchemaGherkins(),
          gherkinService.getGherkinsByConvertCodeId(id),
        ]);

        const allMappings = (mappingResponse.success ? mappingResponse.data : []) || [];
        const mappingList = (Array.isArray(allMappings) ? allMappings : [allMappings]) as MappingLike[];
        const filteredMappings = mappingList.filter((item) => getMappingConvertCodeId(item) === String(id));

        const gherkins = normalizeList(gherkinResponse.success ? gherkinResponse.data : []);
        const gherkinMap = new Map<string, Gherkin>();
        gherkins.forEach((item: any) => {
          const gid = normalizeId(item.id);
          if (gid) {
            gherkinMap.set(gid, item as Gherkin);
          }
        });

        let schemas: Schema[] = [];
        if (convertCodeRecord?.specificationId) {
          const schemaResponse = await schemaService.getSchemasBySpecificationId(convertCodeRecord.specificationId);
          schemas = normalizeList(schemaResponse.success ? schemaResponse.data : []) as Schema[];
        } else {
          const schemaResponse = await schemaService.getSchemas();
          schemas = normalizeList(schemaResponse.success ? schemaResponse.data : []) as Schema[];
        }

        const schemaMap = new Map<string, Schema>();
        schemas.forEach((item) => {
          const sid = normalizeId(item.id);
          if (sid) {
            schemaMap.set(sid, item);
          }
        });

        setSchemaRows(
          schemas
            .map((item) => {
              const sid = normalizeId(item.id);
              if (!sid) {
                return null;
              }

              return {
                id: sid,
                name: item.name || '(Unnamed Schema)',
                description: item.description || '-',
              } as SchemaRow;
            })
            .filter((item): item is SchemaRow => item !== null)
        );

        const rows: MappingRow[] = filteredMappings
          .map((item, index) => {
            const schemaId = normalizeId(item.schemaId) || '-';
            const gherkinId = normalizeId(item.gherkinId) || '-';
            return {
              id: normalizeId(item.id) || `${schemaId}-${gherkinId}-${index}`,
              displayOrder: Number(item.displayOrder ?? index),
              schemaId,
              schemaName: schemaMap.get(schemaId)?.name || '(Unknown Schema)',
              gherkinId,
              gherkinName: gherkinMap.get(gherkinId)?.name || '(Unknown Scenario)',
              description: item.description || '-',
              matchedBy: item.matchedBy || '-',
              matchedAt: item.matchedAt ? new Date(item.matchedAt).toLocaleString() : '-',
            };
          })
          .sort((a, b) => a.displayOrder - b.displayOrder);

        setMappingRows(rows);
      } catch (loadError) {
        console.error('Failed to load report detail:', loadError);
        setError('Failed to load mapping detail data.');
      } finally {
        setLoading(false);
      }
    };

    loadDetail();
  }, [id]);

  const summary = useMemo(() => {
    const schemaCount = new Set(mappingRows.map((x) => x.schemaId)).size;
    const gherkinCount = new Set(mappingRows.map((x) => x.gherkinId)).size;
    return {
      mappingCount: mappingRows.length,
      schemaCount,
      gherkinCount,
    };
  }, [mappingRows]);

  const schemaNameMap = useMemo(() => {
    const map = new Map<string, string>();
    schemaRows.forEach((item) => map.set(item.id, item.name));
    return map;
  }, [schemaRows]);

  const gherkinNameMap = useMemo(() => {
    const map = new Map<string, string>();
    mappingRows.forEach((item) => map.set(item.gherkinId, item.gherkinName));
    return map;
  }, [mappingRows]);

  const getRelationBadge = (relationType: RelationType) => {
    const colors: Record<RelationType, { bg: string; text: string }> = {
      [RelationType.ONE_TO_ONE]: { bg: '#e3f2fd', text: '#1976d2' },
      [RelationType.ONE_TO_MANY]: { bg: '#f3e5f5', text: '#7b1fa2' },
      [RelationType.MANY_TO_ONE]: { bg: '#fff3e0', text: '#e65100' },
      [RelationType.MANY_TO_MANY]: { bg: '#e8f5e9', text: '#2e7d32' },
    };
    const color = colors[relationType];
    return { backgroundColor: color.bg, color: color.text };
  };

  const groupedMappingDisplay = useMemo(() => {
    const grouped: GroupedMappingDisplay[] = [];
    const processedPairs = new Set<string>();

    mappingRows.forEach((pair) => {
      const pairKey = `${pair.schemaId}-${pair.gherkinId}`;
      if (processedPairs.has(pairKey)) {
        return;
      }

      const componentSchemaIds = new Set<string>();
      const componentGherkinIds = new Set<string>();
      const schemaQueue: string[] = [pair.schemaId];
      const gherkinQueue: string[] = [pair.gherkinId];

      while (schemaQueue.length > 0 || gherkinQueue.length > 0) {
        const nextSchemaId = schemaQueue.pop();
        if (nextSchemaId && !componentSchemaIds.has(nextSchemaId)) {
          componentSchemaIds.add(nextSchemaId);
          mappingRows
            .filter((p) => p.schemaId === nextSchemaId)
            .forEach((p) => {
              if (!componentGherkinIds.has(p.gherkinId)) {
                gherkinQueue.push(p.gherkinId);
              }
            });
        }

        const nextGherkinId = gherkinQueue.pop();
        if (nextGherkinId && !componentGherkinIds.has(nextGherkinId)) {
          componentGherkinIds.add(nextGherkinId);
          mappingRows
            .filter((p) => p.gherkinId === nextGherkinId)
            .forEach((p) => {
              if (!componentSchemaIds.has(p.schemaId)) {
                schemaQueue.push(p.schemaId);
              }
            });
        }
      }

      const schemaIds = [...componentSchemaIds];
      const gherkinIds = [...componentGherkinIds];
      const groupPairs = mappingRows.filter(
        (p) => componentSchemaIds.has(p.schemaId) && componentGherkinIds.has(p.gherkinId)
      );
      groupPairs.forEach((p) => processedPairs.add(`${p.schemaId}-${p.gherkinId}`));

      let relationType = RelationType.ONE_TO_ONE;
      if (schemaIds.length > 1 && gherkinIds.length > 1) {
        relationType = RelationType.MANY_TO_MANY;
      } else if (schemaIds.length === 1 && gherkinIds.length > 1) {
        relationType = RelationType.ONE_TO_MANY;
      } else if (schemaIds.length > 1 && gherkinIds.length === 1) {
        relationType = RelationType.MANY_TO_ONE;
      }

      grouped.push({
        displayOrder: Math.min(...groupPairs.map((p) => p.displayOrder)),
        schemaIds,
        gherkinIds,
        pairs: groupPairs,
        relationType,
      });
    });

    return grouped.sort((a, b) => a.displayOrder - b.displayOrder);
  }, [mappingRows]);

  const unmatchedSchemas = useMemo(() => {
    const matchedSchemaIds = new Set(mappingRows.map((item) => item.schemaId));
    return schemaRows.filter((item) => !matchedSchemaIds.has(item.id));
  }, [mappingRows, schemaRows]);

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1.2} alignItems="center">
          <Button
            variant="outlined"
            startIcon={<ArrowLeft size={16} />}
            onClick={() => navigate('/report')}
            sx={{ textTransform: 'none' }}
          >
            Back
          </Button>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Mapping Detail #{id}
          </Typography>
        </Stack>
      </Stack>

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
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
              ConvertCode Info
            </Typography>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} flexWrap="wrap">
              <Chip label={`ID: ${normalizeId(record?.id) || '-'}`} />
              <Chip label={`AI: ${record?.aiMode || '-'}`} />
              <Chip label={`Prompt: ${record?.prompt || '-'}`} />
              <Chip label={`Mappings: ${summary.mappingCount}`} color="primary" />
              <Chip label={`Mapping Groups: ${groupedMappingDisplay.length}`} color="success" />
              <Chip label={`Schemas: ${summary.schemaCount}`} />
              <Chip label={`Scenarios: ${summary.gherkinCount}`} />
              <Chip label={`Unmatched Schemas: ${unmatchedSchemas.length}`} color="warning" />
            </Stack>
          </Paper>

          <Paper sx={{ borderRadius: 2, overflow: 'hidden', mb: 2 }}>
            <Box sx={{ p: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Matched Pairs
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Schemas that already have mapping relations with gherkin scenarios.
              </Typography>
            </Box>
            <Divider />
            <Box sx={{ p: 2 }}>
              {groupedMappingDisplay.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  No matched pairs for this converted code.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {groupedMappingDisplay.map((group, idx) => {
                    const leftSchemaNames = group.schemaIds.map((sid) => `${schemaNameMap.get(sid) || '(Unknown Schema)'} (#${sid})`);
                    const rightGherkinNames = group.gherkinIds.map((gid) => `${gherkinNameMap.get(gid) || '(Unknown Scenario)'} (#${gid})`);
                    const firstPair = group.pairs[0];

                    return (
                    <Box
                      key={`${group.displayOrder}-${idx}`}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1.5,
                        p: 1.5,
                        bgcolor: 'background.paper',
                      }}
                    >
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '40px 1fr 40px 1fr' }, gap: 1.5, alignItems: 'center' }}>
                        <Box
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: 1,
                            bgcolor: 'primary.main',
                            color: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          {group.displayOrder}
                        </Box>

                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.2 }}>
                            Schema
                          </Typography>
                          {leftSchemaNames.map((name) => (
                            <Typography key={name} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              {name}
                            </Typography>
                          ))}
                        </Box>

                        <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, color: 'primary.main' }}>
                          {'->'}
                        </Typography>

                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.2 }}>
                            Matched Scenario
                          </Typography>
                          {rightGherkinNames.map((name) => (
                            <Typography key={name} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              {name}
                            </Typography>
                          ))}
                        </Box>
                      </Box>

                      <Box sx={{ mt: 1 }}>
                        <Box
                          sx={{
                            px: 1,
                            py: 0.3,
                            borderRadius: 1,
                            display: 'inline-flex',
                            alignItems: 'center',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            ...getRelationBadge(group.relationType),
                          }}
                        >
                          {group.relationType}
                        </Box>
                      </Box>

                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mt: 1.2 }}>
                        <Typography variant="caption" color="text.secondary">
                          Description: {firstPair?.description || '-'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Matched By: {firstPair?.matchedBy || '-'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Matched At: {firstPair?.matchedAt || '-'}
                        </Typography>
                      </Stack>
                    </Box>
                  );
                })}
                </Stack>
              )}
            </Box>
          </Paper>

          <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <Box sx={{ p: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Unmatched Schemas
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Schemas in current specification that are not mapped in this converted code.
              </Typography>
            </Box>
            <Divider />
            <Box sx={{ p: 2 }}>
              {unmatchedSchemas.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  All schemas are matched.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {unmatchedSchemas.map((item) => (
                    <Box
                      key={item.id}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1.5,
                        p: 1.5,
                        bgcolor: 'background.paper',
                      }}
                    >
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 40px 1fr' }, gap: 1.5, alignItems: 'center' }}>
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {item.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            Schema #{item.id}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.6 }}>
                            {item.description}
                          </Typography>
                        </Box>

                        <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, color: 'warning.main' }}>
                          {'->'}
                        </Typography>

                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                            (Empty)
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            No matched scenario
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>
          </Paper>
        </>
      )}
    </Box>
  );
};

export default ReportDetailPage;
