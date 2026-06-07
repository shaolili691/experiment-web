import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNotify } from 'react-admin';
import {
  Box,
  Container,
  Paper,
  Typography,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  Tooltip,
} from '@mui/material';
import { ChevronLeft, Copy } from 'lucide-react';

const API_URL = ((globalThis as any).process?.env?.REACT_APP_API_URL) || 'http://localhost:5180/api';

interface ConvertCodeRecord {
  id?: string | number;
  specificationId?: string | number;
  aiMode?: string;
  prompt?: string;
  gherkinCode?: string;
  convertedCode?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface Specification {
  id?: string | number;
  code?: string;
  description?: string;
}

const ConvertCodeView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const notify = useNotify();

  const [record, setRecord] = useState<ConvertCodeRecord | null>(null);
  const [specification, setSpecification] = useState<Specification | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedSection, setCopiedSection] = useState<'code' | null>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!id) {
        notify('Record ID is missing', { type: 'error' });
        navigate('/ConvertCode');
        return;
      }

      try {
        setIsLoading(true);

        // Fetch ConvertCode record
        const token = localStorage.getItem('token');
        const headers = new Headers({ Accept: 'application/json' });
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }

        const recordResponse = await fetch(`${API_URL}/ConvertCode/${id}`, { headers });
        const recordJson = await recordResponse.json();
        const recordData = recordJson.data || recordJson;

        setRecord(recordData);

        // Fetch Specification if specificationId exists
        if (recordData.specificationId) {
          const specResponse = await fetch(`${API_URL}/Specification/${recordData.specificationId}`, { headers });
          const specJson = await specResponse.json();
          const specData = specJson.data || specJson;
          setSpecification(specData);
        }
      } catch (error) {
        console.error('Failed to load record:', error);
        notify('Failed to load record', { type: 'error' });
        navigate('/ConvertCode');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [id, navigate, notify]);

  if (isLoading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress />
      </Container>
    );
  }

  if (!record) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h6" color="error">
          Record not found
        </Typography>
      </Container>
    );
  }

  const gherkinCode = record.gherkinCode || record.convertedCode || '';
  const specCode = specification?.code || '';
  const codeType = (record as any).codeType || 1;

  const getCodeTypeLabel = (type: number) => {
    return type === 2 ? 'Playwright Code' : 'Gherkin Code';
  };

  const handleCopyGherkinCode = async () => {
    setCopiedSection('code');
    setTimeout(() => setCopiedSection(null), 2000);
    if (!gherkinCode.trim()) {
      notify(`No ${getCodeTypeLabel(codeType)} to copy`, { type: 'warning' });
      return;
    }

    try {
      await navigator.clipboard.writeText(gherkinCode);
      notify(`${getCodeTypeLabel(codeType)} copied to clipboard`, { type: 'success' });
    } catch (error) {
      console.error(`Failed to copy ${getCodeTypeLabel(codeType)}:`, error);
      notify(`Failed to copy ${getCodeTypeLabel(codeType)}`, { type: 'error' });
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button
          startIcon={<ChevronLeft />}
          onClick={() => navigate('/ConvertCode')}
          sx={{ textTransform: 'capitalize' }}
        >
          Back
        </Button>
        <Typography variant="h5" sx={{ fontWeight: 'bold' }}>
          Record Details
        </Typography>
      </Box>

      <Paper sx={{ p: 3, mb: 3 }}>
        {/* AI Mode and Prompt */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>
            Metadata
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, mb: 2 }}>
            <Box>
              <Typography variant="subtitle2" sx={{ color: '#666', mb: 1 }}>
                AI Mode
              </Typography>
              <Typography variant="body1" sx={{ p: 1.5, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
                {record.aiMode || '-'}
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ color: '#666', mb: 1 }}>
                Created At
              </Typography>
              <Typography variant="body1" sx={{ p: 1.5, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
                {record.createdAt ? new Date(record.createdAt).toLocaleString() : '-'}
              </Typography>
            </Box>
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        {/* Prompt */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" sx={{ color: '#666', mb: 1 }}>
            Prompt
          </Typography>
          <Box
            sx={{
              p: 2,
              backgroundColor: '#f5f5f5',
              borderRadius: 1,
              minHeight: 80,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'monospace',
              fontSize: '0.875rem',
            }}
          >
            {record.prompt || '-'}
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        {/* Specification Code and Gherkin Code Side by Side */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
          {/* Specification Code */}
          {specification && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>
                Z Notation Specification (ID: {record.specificationId})
              </Typography>
              <Box
                sx={{
                  p: 2,
                  backgroundColor: '#f5f5f5',
                  borderRadius: 1,
                  minHeight: 300,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontFamily: 'monospace',
                  fontSize: '0.875rem',
                  border: '1px solid #e0e0e0',
                  maxHeight: 500,
                  overflow: 'auto',
                }}
              >
                {specCode || '-'}
              </Box>
            </Box>
          )}

          {/* Gherkin Code / Playwright Code */}
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
                {getCodeTypeLabel(codeType)}
              </Typography>
              <Tooltip title={copiedSection === 'code' ? 'Copied!' : 'Copy to clipboard'}>
                <IconButton
                  size="small"
                  onClick={handleCopyGherkinCode}
                  disabled={!gherkinCode.trim()}
                  sx={{
                    color: copiedSection === 'code' ? '#4caf50' : '#666',
                    transition: 'color 0.2s',
                  }}
                >
                  <Copy size={20} />
                </IconButton>
              </Tooltip>
            </Box>
            <Box
              sx={{
                p: 2,
                backgroundColor: '#f5f5f5',
                borderRadius: 1,
                minHeight: 300,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'monospace',
                fontSize: '0.875rem',
                border: '1px solid #e0e0e0',
                maxHeight: 500,
                overflow: 'auto',
              }}
            >
              {gherkinCode || '-'}
            </Box>
          </Box>
        </Box>
      </Paper>
    </Container>
  );
};

export default ConvertCodeView;
