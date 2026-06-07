import React, { useCallback, useEffect, useState } from 'react';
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
import schemaService, { Schema } from '../../services/schemaService.ts';

interface SchemaDecomposeDialogProps {
  open: boolean;
  specificationCode: string;
  specificationId?: string | number | null;
  onClose: () => void;
}

const extractSchemasFromCode = (code: string, specificationId?: string | number | null): Schema[] => {
  const schemaRegex = /\\begin\{schema\}\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
  const rows: Schema[] = [];
  const lines = code.split('\n');
  const seen = new Set<string>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    schemaRegex.lastIndex = 0;
    const match = schemaRegex.exec(line);
    if (!match) {
      continue;
    }

    const name = match[1];
    if (seen.has(name)) {
      continue;
    }

    seen.add(name);
    rows.push({
      specificationId: specificationId || undefined,
      name,
      definition: rawLine,
      description: '',
    });
  }

  return rows.sort((a, b) => a.name.localeCompare(b.name));
};

const SchemaDecomposeDialog: React.FC<SchemaDecomposeDialogProps> = ({
  open,
  specificationCode,
  specificationId,
  onClose,
}) => {
  const notify = useNotify();
  const [rows, setRows] = useState<Schema[]>([]);
  const [loadedDbRows, setLoadedDbRows] = useState<Schema[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isFromDatabase, setIsFromDatabase] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingData, setEditingData] = useState<Schema>({ name: '', definition: '', description: '' });
  const [showNewSchemaForm, setShowNewSchemaForm] = useState(false);
  const [newSchema, setNewSchema] = useState<Schema>({ name: '', definition: '', description: '' });

  const loadSchemas = useCallback(async () => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (specificationId) {
        const response = await schemaService.getSchemasBySpecificationId(specificationId);
        if (response.success && response.data) {
          const data = Array.isArray(response.data) ? response.data : [response.data];
          if (data.length > 0) {
            // Ensure each schema has a definition field (use empty string if not present)
            const normalizedData = data.map(schema => ({
              ...schema,
              definition: schema.definition || '',
              description: schema.description || '',
            }));
            setRows(normalizedData);
            setLoadedDbRows(normalizedData);
            setIsFromDatabase(true);
            setLoading(false);
            return;
          }
        }
      }

      const generated = extractSchemasFromCode(specificationCode, specificationId);
      setRows(generated);
      setLoadedDbRows([]);
      setIsFromDatabase(false);
    } catch (err) {
      console.error('Load schema list error:', err);
      const generated = extractSchemasFromCode(specificationCode, specificationId);
      setRows(generated);
      setLoadedDbRows([]);
      setIsFromDatabase(false);
    } finally {
      setLoading(false);
    }
  }, [specificationCode, specificationId]);

  useEffect(() => {
    if (open) {
      loadSchemas();
    }
  }, [open, loadSchemas]);

  const handleRegenerate = () => {
    const generated = extractSchemasFromCode(specificationCode, specificationId);
    setRows(generated);
    setIsFromDatabase(false);
    setEditingIndex(null);
    setShowNewSchemaForm(false);
    setSuccess('Schemas regenerated from specification code');
    setError('');
    notify('Schemas regenerated from specification code', { type: 'success' });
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
      setError('Schema name is required');
      return;
    }

    if (editingIndex === null) {
      return;
    }

    const duplicate = rows.some((row, idx) => idx !== editingIndex && row.name === editingData.name);
    if (duplicate) {
      setError('Schema name already exists');
      return;
    }

    const next = [...rows];
    next[editingIndex] = {
      ...editingData,
      specificationId: specificationId || editingData.specificationId,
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

  const handleAddSchema = () => {
    if (!newSchema.name?.trim()) {
      setError('Schema name is required');
      return;
    }

    if (rows.some((row) => row.name === newSchema.name)) {
      setError('Schema name already exists');
      return;
    }

    setRows(
      [...rows, { ...newSchema, specificationId: specificationId || undefined }].sort((a, b) =>
        a.name.localeCompare(b.name)
      )
    );
    setNewSchema({ name: '', definition: '', description: '' });
    setShowNewSchemaForm(false);
    setError('');
  };

  const handleSaveAll = async () => {
    if (!specificationId) {
      setError('Specification ID is required to save schemas');
      return;
    }

    if (rows.length === 0) {
      setError('No schemas to save');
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

      const currentIds = new Set(rows.filter((row) => row.id).map((row) => String(row.id)));
      const loadedIds = loadedDbRows.filter((row) => row.id).map((row) => String(row.id));

      for (const oldId of loadedIds) {
        if (!currentIds.has(oldId)) {
          const resp = await schemaService.deleteSchema(oldId);
          if (resp.success) {
            deleted += 1;
          } else {
            failed += 1;
          }
        }
      }

      for (const row of rows) {
        const payload: Schema = {
          ...row,
          specificationId,
          name: row.name.trim(),
          definition: row.definition || '',
          description: row.description || '',
        };

        const response = row.id
          ? await schemaService.updateSchema(row.id, payload)
          : await schemaService.createSchema(payload);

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

      if (failed > 0) {
        const errorMsg = `Save completed with errors. Created: ${created}, Updated: ${updated}, Deleted: ${deleted}, Failed: ${failed}`;
        setError(errorMsg);
        notify(errorMsg, { type: 'warning' });
      } else {
        const successMsg = `Save successful. Created: ${created}, Updated: ${updated}, Deleted: ${deleted}`;
        setSuccess(successMsg);
        notify(successMsg, { type: 'success' });
      }

      await loadSchemas();
    } catch (err) {
      console.error('Save schema list error:', err);
      const errorMsg = 'Failed to save schema list';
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
          <span>Decompose Schema</span>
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

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <strong>Schemas ({rows.length})</strong>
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
                  onClick={() => setShowNewSchemaForm(true)}
                  disabled={saving || showNewSchemaForm}
                  size="small"
                >
                  Add Schema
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
                  {showNewSchemaForm && (
                    <TableRow sx={{ bgcolor: '#f9f9f9' }}>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          value={newSchema.name || ''}
                          onChange={(e) => setNewSchema({ ...newSchema, name: e.target.value })}
                          placeholder="Schema name"
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          maxRows={2}
                          value={newSchema.definition || ''}
                          onChange={(e) => setNewSchema({ ...newSchema, definition: e.target.value })}
                          placeholder="Definition"
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          maxRows={2}
                          value={newSchema.description || ''}
                          onChange={(e) => setNewSchema({ ...newSchema, description: e.target.value })}
                          placeholder="Description"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" onClick={handleAddSchema} disabled={saving} title="Save">
                          <SaveIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            setShowNewSchemaForm(false);
                            setNewSchema({ name: '', definition: '', description: '' });
                          }}
                          title="Cancel"
                        >
                          <CancelIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  )}

                  {rows.length === 0 && !showNewSchemaForm && (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 4, color: '#888' }}>
                        No schema rows
                      </TableCell>
                    </TableRow>
                  )}

                  {rows.map((row, index) => (
                    <TableRow key={`${row.id || 'new'}-${row.name}-${index}`}>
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
                              maxRows={2}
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
                              maxRows={2}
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
                          <TableCell sx={{ maxWidth: '260px', wordBreak: 'break-word', fontFamily: 'monospace', fontSize: '12px' }}>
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
          disabled={saving || loading || rows.length === 0 || editingIndex !== null || showNewSchemaForm}
        >
          {saving ? <CircularProgress size={18} sx={{ mr: 1 }} /> : null}
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SchemaDecomposeDialog;
