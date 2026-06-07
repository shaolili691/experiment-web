import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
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
  Tooltip,
  Typography,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import DataObjectIcon from '@mui/icons-material/DataObject';
import { useNavigate } from 'react-router-dom';
import { useNotify } from 'react-admin';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import SchemaDecomposeDialog from './SchemaDecomposeDialog.tsx';

const truncate = (text?: string, max = 120) => {
  if (!text) {
    return '-';
  }
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

const SpecificationPage: React.FC = () => {
  const navigate = useNavigate();
  const notify = useNotify();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<ZNotationCode[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ZNotationCode | null>(null);
  const [schemaDialogOpen, setSchemaDialogOpen] = useState(false);
  const [schemaTarget, setSchemaTarget] = useState<ZNotationCode | null>(null);

  const loadSpecifications = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await specificationService.getSpecifications();
      if (response.success && response.data) {
        const data = Array.isArray(response.data) ? response.data : [response.data];
        setItems(data);
      } else {
        setItems([]);
        setError(response.error || 'Failed to load specifications');
      }
    } catch (err) {
      console.error('Load specifications error:', err);
      setItems([]);
      setError('Failed to load specifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSpecifications();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget?.id) {
      return;
    }

    setDeleting(true);
    setError('');

    try {
      const response = await specificationService.deleteSpecification(deleteTarget.id);
      if (response.success) {
        notify('Specification deleted successfully', { type: 'success' });
        setDeleteTarget(null);
        await loadSpecifications();
      } else {
        const errorMsg = response.error || 'Failed to delete specification';
        setError(errorMsg);
        notify(errorMsg, { type: 'error' });
      }
    } catch (err) {
      console.error('Delete specification error:', err);
      const errorMsg = 'Failed to delete specification';
      setError(errorMsg);
      notify(errorMsg, { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
          Specification List
        </Typography>
        <Button variant="contained" onClick={() => navigate('/specification/create')}>
          New Specification
        </Button>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell><strong>ID</strong></TableCell>
                <TableCell><strong>Name</strong></TableCell>
                <TableCell><strong>Code</strong></TableCell>
                <TableCell><strong>Description</strong></TableCell>
                <TableCell align="center"><strong>Action</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 4, color: '#888' }}>
                    No specification records
                  </TableCell>
                </TableRow>
              )}
              {items.map((item) => (
                <TableRow key={String(item.id)}>
                  <TableCell>{item.id}</TableCell>
                  <TableCell>{item.name || '-'}</TableCell>
                  <TableCell sx={{ maxWidth: 280, wordBreak: 'break-word', fontFamily: "'Courier New', monospace", fontSize: '12px' }}>
                    {truncate(item.code, 140)}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 220, wordBreak: 'break-word' }}>
                    {truncate(item.description, 100)}
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center', alignItems: 'center' }}>
                      <Tooltip title="View">
                        <IconButton size="small" onClick={() => navigate(`/specification/view/${item.id}`)}>
                          <VisibilityIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit">
                        <IconButton size="small" onClick={() => navigate(`/specification/edit/${item.id}`)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton size="small" color="error" onClick={() => setDeleteTarget(item)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Schema">
                        <IconButton
                          size="small"
                          onClick={() => {
                            setSchemaTarget(item);
                            setSchemaDialogOpen(true);
                          }}
                        >
                          <DataObjectIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          Delete specification id: {deleteTarget?.id} ?
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleting}>
            {deleting ? <CircularProgress size={18} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>

      <SchemaDecomposeDialog
        open={schemaDialogOpen}
        specificationCode={schemaTarget?.code || ''}
        specificationId={schemaTarget?.id}
        onClose={() => {
          setSchemaDialogOpen(false);
          setSchemaTarget(null);
        }}
      />
    </Container>
  );
};

export default SpecificationPage;
