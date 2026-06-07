import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CancelIcon from '@mui/icons-material/Cancel';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import RefreshIcon from '@mui/icons-material/Refresh';
import SaveIcon from '@mui/icons-material/Save';
import { useNotify } from 'react-admin';
import gherkinService, { Gherkin } from '../../services/gherkinService.ts';

//scenario功能场景，根据codetype进行分支，如果是gherkin code使用当前分支；如果是playwright code则进行test('Scenario:进行过滤，得到test case所有名字


interface ScenarioRow {
  id?: string | number;
  name: string;
  definition: string;
  description?: string;
}

interface ConvertCodeScenarioDialogProps {
  open: boolean;
  convertCodeId?: string | number;
  gherkinCode: string;
  onClose: () => void;
}

const parseKeywords = (value: string): string[] => {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    )
  );
};

const extractRowsFromCode = (code: string, keywordInput: string): ScenarioRow[] => {
  const keywords = parseKeywords(keywordInput);
  if (!code?.trim() || keywords.length === 0) {
    return [];
  }

  const lines = code.split('\n');
  const rows: ScenarioRow[] = [];

  let currentName = '';
  let currentBlock: string[] = [];

  const isStartLine = (line: string): { matched: boolean; name: string } => {
    const trimmed = line.trim();
    for (const keyword of keywords) {
      const regex = new RegExp(`^${keyword}\\b\\s*[:\\-]?\\s*(.*)$`, 'i');
      const match = trimmed.match(regex);
      if (match) {
        return {
          matched: true,
          name: match[1]?.trim() || keyword,
        };
      }
    }

    return { matched: false, name: '' };
  };

  for (const rawLine of lines) {
    const status = isStartLine(rawLine);

    if (status.matched) {
      if (currentBlock.length > 0) {
        rows.push({
          name: currentName,
          definition: currentBlock.join('\n').trim(),
          description: '',
        });
      }

      currentName = status.name;
      currentBlock = [rawLine];
      continue;
    }

    if (currentBlock.length > 0) {
      currentBlock.push(rawLine);
    }
  }

  if (currentBlock.length > 0) {
    rows.push({
      name: currentName,
      definition: currentBlock.join('\n').trim(),
      description: '',
    });
  }

  return rows;
};

const ConvertCodeScenarioDialog: React.FC<ConvertCodeScenarioDialogProps> = ({
  open,
  convertCodeId,
  gherkinCode,
  onClose,
}) => {
  const notify = useNotify();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [rows, setRows] = useState<ScenarioRow[]>([]);
  const [loadedDbRows, setLoadedDbRows] = useState<ScenarioRow[]>([]);
  const [isFromDatabase, setIsFromDatabase] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingData, setEditingData] = useState<ScenarioRow>({ name: '', definition: '', description: '' });
  const [showNewRowForm, setShowNewRowForm] = useState(false);
  const [newRow, setNewRow] = useState<ScenarioRow>({ name: '', definition: '', description: '' });
  const [keywords, setKeywords] = useState('Scenario,Feature');
  const [isDataRegenerated, setIsDataRegenerated] = useState(false);

  const parsedKeywordList = useMemo(() => parseKeywords(keywords), [keywords]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Try to load from database first
      if (convertCodeId) {
        const response = await gherkinService.getGherkinsByConvertCodeId(convertCodeId);
        if (response.success && response.data) {
          const data = Array.isArray(response.data) ? response.data : [response.data];
          if (data.length > 0) {
            // Normalize data structure
            const normalizedData = data.map((gherkin: Gherkin) => ({
              id: gherkin.id,
              name: gherkin.name,
              definition: gherkin.definition || '',
              description: gherkin.description || '',
            }));
            setRows(normalizedData);
            setLoadedDbRows(normalizedData);
            setIsFromDatabase(true);
            setLoading(false);
            return;
          }
        }
      }

      // If no data from database, generate from code
      const generated = extractRowsFromCode(gherkinCode || '', keywords);
      setRows(generated);
      setLoadedDbRows([]);
      setIsFromDatabase(false);
    } catch (err) {
      console.error('Load gherkin rows error:', err);
      // Fallback to auto-generation
      const generated = extractRowsFromCode(gherkinCode || '', keywords);
      setRows(generated);
      setLoadedDbRows([]);
      setIsFromDatabase(false);
    } finally {
      setLoading(false);
    }
  }, [convertCodeId, gherkinCode, keywords]);

  useEffect(() => {
    if (open) {
      loadRows();
    }
  }, [open, loadRows]);

  const handleRegenerate = () => {
    const generated = extractRowsFromCode(gherkinCode || '', keywords);
    setRows(generated);
    setIsFromDatabase(false);
    setIsDataRegenerated(true);
    setLoadedDbRows([]);
    setEditingIndex(null);
    setShowNewRowForm(false);
    setError('');
    setSuccess(`Rows regenerated by keywords: ${parsedKeywordList.join(', ') || '-'}`);
    notify(`Rows regenerated by keywords: ${parsedKeywordList.join(', ') || '-'}`, { type: 'success' });
  };

  const handleEdit = (index: number) => {
    setEditingIndex(index);
    setEditingData({ ...rows[index] });
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditingData({ name: '', definition: '', description: '' });
  };

  const handleSaveEdit = () => {
    if (!editingData.name?.trim()) {
      setError('Name is required');
      return;
    }

    if (editingIndex === null) {
      return;
    }

    const next = [...rows];
    next[editingIndex] = {
      ...editingData,
      name: editingData.name.trim(),
      definition: editingData.definition || '',
      description: editingData.description || '',
    };

    setRows(next);
    setEditingIndex(null);
    setEditingData({ name: '', definition: '', description: '' });
    setError('');
  };

  const handleDelete = (index: number) => {
    setRows(rows.filter((_, idx) => idx !== index));
    if (editingIndex === index) {
      setEditingIndex(null);
      setEditingData({ name: '', definition: '', description: '' });
    }
  };

  const handleAddRow = () => {
    if (!newRow.name?.trim()) {
      setError('Name is required');
      return;
    }

    setRows([
      ...rows,
      {
        name: newRow.name.trim(),
        definition: newRow.definition || '',
        description: newRow.description || '',
      },
    ]);

    setNewRow({ name: '', definition: '', description: '' });
    setShowNewRowForm(false);
    setError('');
  };

  const handleSaveAll = async () => {
    if (!convertCodeId) {
      setError('ConvertCode ID is required to save gherkin rows');
      return;
    }

    if (rows.length === 0) {
      setError('No rows to save');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      let created = 0;
      let updated = 0;
      let deleted = 0;
      let failed = 0;

      if (isDataRegenerated) {
        console.log('🔄 Whole replacement mode: replacing all data for convertCodeId:', convertCodeId);

        const existingResponse = await gherkinService.getGherkinsByConvertCodeId(convertCodeId);
        const existingRows = existingResponse.success && existingResponse.data
          ? (Array.isArray(existingResponse.data) ? existingResponse.data : [existingResponse.data])
          : [];
        const existingIds = existingRows
          .map((row) => row.id)
          .filter((id): id is string | number => id !== undefined && id !== null);

        console.log('📋 Existing record IDs for convertCodeId:', convertCodeId, existingIds);

        if (existingIds.length > 0) {
          const deleteResponse = await gherkinService.deleteGherkinsByIds(existingIds);
          if (!deleteResponse.success) {
            const errorMsg = deleteResponse.error || 'Failed to delete existing records';
            setError(errorMsg);
            notify(errorMsg, { type: 'error' });
            return;
          }

          deleted = existingIds.length;
        }

        for (const row of rows) {
          const payload: Gherkin = {
            convertCodeId,
            name: row.name.trim(),
            definition: row.definition || '',
            description: row.description || '',
          };

          const response = await gherkinService.createGherkin(payload);
          if (response.success) {
            created += 1;
          } else {
            failed += 1;
          }
        }

        if (failed === 0) {
          setIsDataRegenerated(false);
        }
      } else {
        const currentIds = new Set(rows.filter((row) => row.id).map((row) => String(row.id)));
        const loadedIds = loadedDbRows.filter((row) => row.id).map((row) => String(row.id));

        for (const oldId of loadedIds) {
          if (!currentIds.has(oldId)) {
            const resp = await gherkinService.deleteGherkin(oldId);
            if (resp.success) {
              deleted += 1;
            } else {
              failed += 1;
            }
          }
        }

        for (const row of rows) {
          const payload: Gherkin = {
            ...row,
            convertCodeId,
            name: row.name.trim(),
            definition: row.definition || '',
            description: row.description || '',
          };

          const response = row.id
            ? await gherkinService.updateGherkin(row.id, payload)
            : await gherkinService.createGherkin(payload);

          if (response.success) {
            if (row.id) {
              updated += 1;
            } else {
              created += 1;
            }
          } else {
            failed += 1;
          }
        }
      }

      if (failed > 0) {
        const errorMsg = `Save completed with errors. Created: ${created}, Updated: ${updated}, Deleted: ${deleted}, Failed: ${failed}`;
        setError(errorMsg);
        notify(errorMsg, { type: 'warning' });
      } else {
        const successMsg = `Save successful. Created: ${created}, Updated: ${updated}, Deleted: ${deleted}`;
        setSuccess(successMsg);
        notify(successMsg, { type: 'success' });
      }

      await loadRows();
    } catch (err) {
      console.error('Save gherkin rows error:', err);
      const errorMsg = 'Failed to save gherkin rows';
      setError(errorMsg);
      notify(errorMsg, { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Scenario/Feature Extractor</span>
          <Box
            sx={{
              px: 1.5,
              py: 0.5,
              bgcolor: isFromDatabase ? '#c8e6c9' : '#fff9c4',
              borderRadius: '4px',
              fontSize: '12px',
            }}
          >
            {isFromDatabase ? 'From Database' : 'Auto Generated'}
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: 2, maxHeight: '70vh', overflowY: 'auto' }}>
        {error && (
          <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2 }}>
          <TextField
            fullWidth
            size="small"
            label="Keywords"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="Scenario,Feature"
            helperText="Comma-separated keywords, e.g. Scenario,Feature"
            disabled={saving}
          />
        </Box>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <strong>Rows ({rows.length})</strong>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={handleRegenerate}
                  disabled={saving}
                  size="small"
                >
                  Regenerate
                </Button>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setShowNewRowForm(true)}
                  disabled={saving || showNewRowForm}
                  size="small"
                >
                  Add Row
                </Button>
              </Box>
            </Box>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow sx={{ bgcolor: '#f5f5f5' }}>
                    <TableCell><strong>Name</strong></TableCell>
                    <TableCell><strong>Definition</strong></TableCell>
                    <TableCell><strong>Description</strong></TableCell>
                    <TableCell align="center"><strong>Action</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {showNewRowForm && (
                    <TableRow sx={{ bgcolor: '#f9f9f9' }}>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          value={newRow.name || ''}
                          onChange={(e) => setNewRow({ ...newRow, name: e.target.value })}
                          placeholder="Name"
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          maxRows={3}
                          value={newRow.definition || ''}
                          onChange={(e) => setNewRow({ ...newRow, definition: e.target.value })}
                          placeholder="Definition"
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          maxRows={3}
                          value={newRow.description || ''}
                          onChange={(e) => setNewRow({ ...newRow, description: e.target.value })}
                          placeholder="Description"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" onClick={handleAddRow} disabled={saving} title="Save">
                          <SaveIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            setShowNewRowForm(false);
                            setNewRow({ name: '', definition: '', description: '' });
                          }}
                          title="Cancel"
                        >
                          <CancelIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  )}

                  {rows.length === 0 && !showNewRowForm && (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 4, color: '#888' }}>
                        No rows extracted by current keywords
                      </TableCell>
                    </TableRow>
                  )}

                  {rows.map((row, index) => (
                    <TableRow key={`${row.name}-${index}`}>
                      {editingIndex === index ? (
                        <>
                          <TableCell>
                            <TextField
                              size="small"
                              fullWidth
                              value={editingData.name || ''}
                              onChange={(e) => setEditingData({ ...editingData, name: e.target.value })}
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              fullWidth
                              multiline
                              maxRows={3}
                              value={editingData.definition || ''}
                              onChange={(e) =>
                                setEditingData({ ...editingData, definition: e.target.value })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              fullWidth
                              multiline
                              maxRows={3}
                              value={editingData.description || ''}
                              onChange={(e) =>
                                setEditingData({ ...editingData, description: e.target.value })
                              }
                            />
                          </TableCell>
                          <TableCell align="center">
                            <IconButton size="small" onClick={handleSaveEdit} disabled={saving} title="Save">
                              <SaveIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={handleCancelEdit}
                              disabled={saving}
                              title="Cancel"
                            >
                              <CancelIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{row.name}</TableCell>
                          <TableCell sx={{ maxWidth: '260px', wordBreak: 'break-word', whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: '12px' }}>
                            {row.definition}
                          </TableCell>
                          <TableCell sx={{ maxWidth: '220px', wordBreak: 'break-word' }}>
                            {row.description}
                          </TableCell>
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              onClick={() => handleEdit(index)}
                              disabled={saving || editingIndex !== null}
                              title="Edit"
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={() => handleDelete(index)}
                              disabled={saving || editingIndex !== null}
                              title="Delete"
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          color="success"
          onClick={handleSaveAll}
          disabled={saving || loading || rows.length === 0 || editingIndex !== null || showNewRowForm}
        >
          {saving ? <CircularProgress size={18} sx={{ mr: 1 }} /> : null}
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ConvertCodeScenarioDialog;
