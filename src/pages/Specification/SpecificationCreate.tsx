import React, { useState } from 'react';
import { Alert, Container } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useNotify } from 'react-admin';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import SpecificationForm from './SpecificationForm.tsx';

const SpecificationCreate: React.FC = () => {
  const navigate = useNavigate();
  const notify = useNotify();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState<ZNotationCode>({
    name: '',
    code: '',
    description: '',
  });

  const handleSave = async () => {
    if (!formData.name?.trim() || !formData.code?.trim()) {
      setError('Name and code are required');
      notify('Name and code are required', { type: 'error' });
      return;
    }

    setSaving(true);
    setError('');

    try {
      const response = await specificationService.createSpecification(formData);
      if (response.success) {
        notify('Specification created successfully', { type: 'success' });
        navigate('/specification');
      } else {
        const errorMsg = response.error || 'Failed to create specification';
        setError(errorMsg);
        notify(errorMsg, { type: 'error' });
      }
    } catch (err) {
      console.error('Create specification error:', err);
      const errorMsg = 'Failed to create specification';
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

      <SpecificationForm
        title="Create Specification"
        value={formData}
        onChange={setFormData}
        onSubmit={handleSave}
        onCancel={() => navigate('/specification')}
        submitLabel="Create"
        saving={saving}
      />
    </Container>
  );
};

export default SpecificationCreate;
