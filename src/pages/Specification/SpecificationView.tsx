import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Container } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import SpecificationForm from './SpecificationForm.tsx';

const SpecificationView: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [loading, setLoading] = useState(false);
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
          title={`View Specification #${id}`}
          value={formData}
          readOnly
          onCancel={() => navigate('/specification')}
        />
      )}
    </Container>
  );
};

export default SpecificationView;
