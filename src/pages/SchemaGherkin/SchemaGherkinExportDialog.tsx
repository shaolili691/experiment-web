import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  LinearProgress,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material';
import * as XLSX from 'xlsx';
import { Schema } from '../../services/schemaService.ts';
import { Gherkin, gherkinService } from '../../services/gherkinService.ts';
import schemaGherkinService from '../../services/schemaGherkinService.ts';
import { ConvertCodeRecord } from '../../services/convertCodeService.ts';

interface ExportPair {
  schemaId: string | number;
  gherkinId: string | number;
  displayOrder: number;
}

interface ExportGroup {
  displayOrder: number;
  relationType: string;
  pairs: ExportPair[];
  schemaIds: (string | number)[];
  gherkinIds: (string | number)[];
}

interface SchemaGherkinExportDialogProps {
  open: boolean;
  onClose: () => void;
  specificationName?: string;
  specificationId?: string | number;
  convertCodes: ConvertCodeRecord[];
  selectedConvertCode: ConvertCodeRecord | null;
  schemas: Schema[];
  gherkins: Gherkin[];
  mappings: ExportPair[];
  groupedMappings: ExportGroup[];
}

type ExportScope = 'single' | 'all';

const normalizeId = (id: string | number | undefined | null): string | null => {
  if (id === undefined || id === null) return null;
  return String(id);
};

/**
 * Build connected-component BFS groupings for a given set of pairs.
 * Used when loading data for "all convertcodes" export mode.
 */
function buildGroupedMappings(
  schemas: Schema[],
  gherkins: Gherkin[],
  rawMappings: any[]
): ExportGroup[] {
  const schemaIdSet = new Set(
    schemas.map((s) => normalizeId(s.id)).filter((x): x is string => x !== null)
  );
  const gherkinIdSet = new Set(
    gherkins.map((g) => normalizeId(g.id)).filter((x): x is string => x !== null)
  );

  const pairByKey = new Map<string, ExportPair>();
  rawMappings.forEach((m) => {
    const sid = normalizeId(m.schemaId);
    const gid = normalizeId(m.gherkinId);
    if (!sid || !gid || !schemaIdSet.has(sid) || !gherkinIdSet.has(gid)) return;
    const key = `${sid}-${gid}`;
    if (!pairByKey.has(key)) {
      pairByKey.set(key, { schemaId: sid, gherkinId: gid, displayOrder: m.displayOrder ?? 999 });
    }
  });

  const pairs = Array.from(pairByKey.values());
  const grouped: ExportGroup[] = [];
  const processed = new Set<string>();

  pairs.forEach((pair) => {
    const key = `${pair.schemaId}-${pair.gherkinId}`;
    if (processed.has(key)) return;

    const compSchemas = new Set<string | number>();
    const compGherkins = new Set<string | number>();
    const sq: (string | number)[] = [pair.schemaId];
    const gq: (string | number)[] = [pair.gherkinId];

    while (sq.length || gq.length) {
      const s = sq.pop();
      if (s !== undefined && !compSchemas.has(s)) {
        compSchemas.add(s);
        pairs
          .filter((p) => p.schemaId === s)
          .forEach((p) => { if (!compGherkins.has(p.gherkinId)) gq.push(p.gherkinId); });
      }
      const g = gq.pop();
      if (g !== undefined && !compGherkins.has(g)) {
        compGherkins.add(g);
        pairs
          .filter((p) => p.gherkinId === g)
          .forEach((p) => { if (!compSchemas.has(p.schemaId)) sq.push(p.schemaId); });
      }
    }

    const sIds = [...compSchemas];
    const gIds = [...compGherkins];
    const groupPairs = pairs.filter(
      (p) => compSchemas.has(p.schemaId) && compGherkins.has(p.gherkinId)
    );
    groupPairs.forEach((p) => processed.add(`${p.schemaId}-${p.gherkinId}`));

    let relationType = '1:1';
    if (sIds.length > 1 && gIds.length > 1) relationType = 'M:N';
    else if (sIds.length === 1 && gIds.length > 1) relationType = '1:N';
    else if (sIds.length > 1 && gIds.length === 1) relationType = 'N:1';

    grouped.push({
      displayOrder: Math.min(...groupPairs.map((p) => p.displayOrder)),
      relationType,
      pairs: groupPairs,
      schemaIds: sIds,
      gherkinIds: gIds,
    });
  });

  return grouped.sort((a, b) => a.displayOrder - b.displayOrder);
}

/**
 * Build one Excel worksheet for a single convert code.
 *
 * Layout per sheet:
 *   Row 1  Specification  | {name}
 *   Row 2  ConvertCode    | #{id} | {aiMode}
 *   Row 3  Total Schemas  | {n} | Matched | {m} | Unmatched | {u}
 *   Row 4  Total Scenarios| {n} | Matched | {m} | Unmatched | {u}
 *   Row 5  (empty)
 *   Row 6  Schema Name | Relation Type | Matched Scenarios
 *   Row 7+ one row per schema (matched scenarios joined by newline)
 */
function buildWorksheet(
  specName: string,
  convertCode: ConvertCodeRecord,
  schemas: Schema[],
  gherkins: Gherkin[],
  mappings: ExportPair[],
  groupedMappings: ExportGroup[]
): XLSX.WorkSheet {
  // gherkinId → Gherkin
  const gherkinById = new Map<string, Gherkin>();
  gherkins.forEach((g) => {
    const id = normalizeId(g.id);
    if (id) gherkinById.set(id, g);
  });

  // schemaId → relationType (from component grouping)
  const schemaToRelation = new Map<string, string>();
  groupedMappings.forEach((group) => {
    group.schemaIds.forEach((sid) => {
      const nsid = normalizeId(sid);
      if (nsid) schemaToRelation.set(nsid, group.relationType);
    });
  });

  // schemaId → ordered list of matched scenario names
  const schemaToScenarios = new Map<string, string[]>();
  [...mappings]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .forEach((m) => {
      const sid = normalizeId(m.schemaId);
      const gid = normalizeId(m.gherkinId);
      if (!sid || !gid) return;
      const name = gherkinById.get(gid)?.name || gid;
      if (!schemaToScenarios.has(sid)) schemaToScenarios.set(sid, []);
      schemaToScenarios.get(sid)!.push(name);
    });

  // Stats
  const matchedSchemaCount = new Set(
    mappings.map((m) => normalizeId(m.schemaId)).filter((x): x is string => x !== null)
  ).size;
  const matchedGherkinCount = new Set(
    mappings.map((m) => normalizeId(m.gherkinId)).filter((x): x is string => x !== null)
  ).size;

  const aoa: any[][] = [
    ['Specification', specName],
    ['ConvertCode', `#${convertCode.id} | ${convertCode.aiMode || 'N/A'}`],
    ['Total Schemas', schemas.length, 'Matched', matchedSchemaCount, 'Unmatched', schemas.length - matchedSchemaCount],
    ['Total Scenarios', gherkins.length, 'Matched', matchedGherkinCount, 'Unmatched', gherkins.length - matchedGherkinCount],
    [],
    ['Schema Name', 'Relation Type', 'Matched Scenarios'],
  ];

  // One row per schema (preserves specification order)
  schemas.forEach((schema) => {
    const sid = normalizeId(schema.id);
    if (!sid) return;
    const relationType = schemaToRelation.get(sid) || '';
    const scenarios = schemaToScenarios.get(sid) || [];
    aoa.push([schema.name || '', relationType, scenarios.join('\n')]);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 40 }, { wch: 12 }, { wch: 80 }];

  // Enable text wrap for the Scenarios column (C, index 2); data starts at row index 6
  schemas.forEach((_, rowIdx) => {
    const cellRef = XLSX.utils.encode_cell({ r: 6 + rowIdx, c: 2 });
    if (ws[cellRef]) {
      ws[cellRef].s = { alignment: { wrapText: true, vertical: 'top' } };
    }
  });

  return ws;
}

const SchemaGherkinExportDialog: React.FC<SchemaGherkinExportDialogProps> = ({
  open,
  onClose,
  specificationName,
  specificationId,
  convertCodes,
  selectedConvertCode,
  schemas,
  gherkins,
  mappings,
  groupedMappings,
}) => {
  const [scope, setScope] = useState<ExportScope>('single');
  const [generating, setGenerating] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [error, setError] = useState('');
  const [fileBlob, setFileBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState('');

  const closeDialog = () => {
    if (generating) return;
    setError('');
    setFileBlob(null);
    setFileName('');
    onClose();
  };

  const handleScopeChange = (newScope: ExportScope) => {
    setScope(newScope);
    setFileBlob(null);
    setFileName('');
    setError('');
  };

  const generateExport = async () => {
    setGenerating(true);
    setError('');
    setFileBlob(null);
    setFileName('');
    setLoadingProgress(0);

    try {
      const workbook = XLSX.utils.book_new();
      const specName = specificationName || '';
      const safeSpec = specName.replace(/[^a-zA-Z0-9-_]/g, '_') || 'spec';
      const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');

      if (scope === 'single') {
        if (!selectedConvertCode) {
          setError('No convert code selected');
          return;
        }
        const ws = buildWorksheet(
          specName, selectedConvertCode, schemas, gherkins, mappings, groupedMappings
        );
        XLSX.utils.book_append_sheet(workbook, ws, `CC-${selectedConvertCode.id}`.slice(0, 31));
        setFileName(`schema-gherkin-${safeSpec}-CC${selectedConvertCode.id}-${timestamp}.xlsx`);
      } else {
        // All convert codes — one sheet each
        if (!specificationId) {
          setError('Specification ID is required for exporting all convert codes');
          return;
        }
        if (convertCodes.length === 0) {
          setError('No convert codes available');
          return;
        }

        for (let i = 0; i < convertCodes.length; i++) {
          const cc = convertCodes[i];
          setLoadingProgress(Math.round((i / convertCodes.length) * 100));

          let ccGherkins: Gherkin[];
          let ccMappings: ExportPair[];
          let ccGrouped: ExportGroup[];

          if (cc.id !== undefined && normalizeId(cc.id) === normalizeId(selectedConvertCode?.id)) {
            // Reuse current view data
            ccGherkins = gherkins;
            ccMappings = mappings;
            ccGrouped = groupedMappings;
          } else {
            if (cc.id === undefined) continue;

            const [gRes, mRes] = await Promise.all([
              gherkinService.getGherkinsByConvertCodeId(cc.id),
              schemaGherkinService.getSchemaGherkinsBySpecificationAndConvertCodeId(
                specificationId,
                cc.id
              ),
            ]);

            ccGherkins =
              gRes.success && gRes.data
                ? Array.isArray(gRes.data) ? gRes.data : [gRes.data]
                : [];

            const rawMappings =
              mRes.success && mRes.data
                ? Array.isArray(mRes.data) ? mRes.data : [mRes.data]
                : [];

            ccMappings = (rawMappings as any[])
              .filter((m) => m.schemaId && m.gherkinId)
              .map((m) => ({
                schemaId: m.schemaId as string | number,
                gherkinId: m.gherkinId as string | number,
                displayOrder: (m.displayOrder as number) ?? 999,
              }));

            ccGrouped = buildGroupedMappings(schemas, ccGherkins, ccMappings);
          }

          const ws = buildWorksheet(specName, cc, schemas, ccGherkins, ccMappings, ccGrouped);
          XLSX.utils.book_append_sheet(workbook, ws, `CC-${cc.id}`.slice(0, 31));
        }

        setLoadingProgress(100);
        setFileName(`schema-gherkin-${safeSpec}-ALL-${timestamp}.xlsx`);
      }

      const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      setFileBlob(
        new Blob([buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
      );
    } catch (err) {
      console.error('Export error:', err);
      setError('Failed to generate export file');
    } finally {
      setGenerating(false);
    }
  };

  const downloadFile = () => {
    if (!fileBlob || !fileName) return;
    const url = URL.createObjectURL(fileBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onClose={closeDialog} maxWidth="sm" fullWidth>
      <DialogTitle>Export Mapping Data</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 1 }}>
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Export Scope</FormLabel>
            <RadioGroup
              value={scope}
              onChange={(e) => handleScopeChange(e.target.value as ExportScope)}
            >
              <FormControlLabel
                value="single"
                control={<Radio size="small" />}
                label={
                  selectedConvertCode
                    ? `Current ConvertCode (#${selectedConvertCode.id} | ${selectedConvertCode.aiMode || 'N/A'})`
                    : 'Current ConvertCode (none selected)'
                }
                disabled={!selectedConvertCode}
              />
              <FormControlLabel
                value="all"
                control={<Radio size="small" />}
                label={`All ConvertCodes (${convertCodes.length} total)`}
                disabled={convertCodes.length === 0 || !specificationId}
              />
            </RadioGroup>
          </FormControl>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            {scope === 'single'
              ? 'Exports one sheet for the current convert code.'
              : `Exports one sheet per convert code (${convertCodes.length} sheets total).`}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Each sheet has statistics rows at the top, then one row per schema — matched
            scenarios are merged into one cell. Schemas with no match show an empty scenario
            cell.
          </Typography>

          {generating && scope === 'all' && (
            <Box sx={{ mt: 1.5, mb: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Loading convert code data… {loadingProgress}%
              </Typography>
              <LinearProgress variant="determinate" value={loadingProgress} sx={{ mt: 0.5 }} />
            </Box>
          )}

          {error && (
            <Alert severity="error" sx={{ mt: 1 }}>
              {error}
            </Alert>
          )}
          {fileBlob && (
            <Alert severity="success" sx={{ mt: 1 }}>
              File ready: <strong>{fileName}</strong>
            </Alert>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog} disabled={generating}>
          Close
        </Button>
        <Button
          variant="outlined"
          onClick={generateExport}
          disabled={generating || (scope === 'single' && !selectedConvertCode)}
        >
          {generating && <CircularProgress size={16} sx={{ mr: 1 }} />}
          Generate
        </Button>
        <Button variant="contained" onClick={downloadFile} disabled={!fileBlob || generating}>
          Download
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SchemaGherkinExportDialog;
