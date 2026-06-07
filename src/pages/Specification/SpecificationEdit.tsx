import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Container } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import { useNotify } from 'react-admin';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import SpecificationForm from './SpecificationForm.tsx';

const SpecificationEdit: React.FC = () => {
  const navigate = useNavigate();
  const notify = useNotify();
  const { id } = useParams();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState<ZNotationCode>({
    name: '',
    code: '',
    description: '',
  });

  const loadOne = useCallback(async () => {
    if (!id) {
      setError('Invalid specification id');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await specificationService.getSpecificationById(id);
      if (response.success && response.data) {
        const data = Array.isArray(response.data) ? response.data[0] : response.data;
        setFormData({
          ...data,
          name: data.name || '',
          code: data.code || '',
          description: data.description || '',
        });
      } else {
        setError(response.error || 'Failed to load specification');
      }
    } catch (err) {
      console.error('Load specification error:', err);
      setError('Failed to load specification');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOne();
  }, [loadOne]);

  const handleSave = async () => {
    if (!id || !formData.name?.trim() || !formData.code?.trim()) {
      const errorMsg = 'Name and code are required';
      setError(errorMsg);
      notify(errorMsg, { type: 'error' });
      return;
    }

    setSaving(true);
    setError('');

    try {
      const response = await specificationService.updateSpecification(id, formData);
      if (response.success) {
        notify('Specification updated successfully', { type: 'success' });
        navigate('/specification');
      } else {
        const errorMsg = response.error || 'Failed to update specification';
        setError(errorMsg);
        notify(errorMsg, { type: 'error' });
      }
    } catch (err) {
      console.error('Update specification error:', err);
      const errorMsg = 'Failed to update specification';
      setError(errorMsg);
      notify(errorMsg, { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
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
        <SpecificationForm
          title={`Edit Specification #${id}`}
          value={formData}
          onChange={setFormData}
          onSubmit={handleSave}
          onCancel={() => navigate('/specification')}
          submitLabel="Save"
          saving={saving}
        />
      )}
    </Container>
  );
};

export default SpecificationEdit;
