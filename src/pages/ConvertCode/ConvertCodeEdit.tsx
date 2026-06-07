import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNotify } from 'react-admin';
import {
  Box,
  Container,
  Paper,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Tooltip,
  IconButton,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import { MdContentCopy, MdSave } from 'react-icons/md';
import { ChevronLeft } from 'lucide-react';

const API_URL = ((globalThis as any).process?.env?.REACT_APP_API_URL) || 'http://localhost:5180/api';

interface ConvertCodeRecord {
  id?: string | number;
  specificationId?: string | number;
  aiMode?: string;
  prompt?: string;
  gherkinCode?: string;
  convertedCode?: string;
  codeType?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface Specification {
  id?: string | number;
  name?: string;
  code?: string;
}

const ConvertCodeEdit: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const notify = useNotify();

  const [record, setRecord] = useState<ConvertCodeRecord | null>(null);
  const [specification, setSpecification] = useState<Specification | null>(null);
  const [convertedCode, setConvertedCode] = useState('');
  const [aiMode, setAiMode] = useState('');
  const [prompt, setPrompt] = useState('');
  const [codeType, setCodeType] = useState<number>(1);
  const [copiedSection, setCopiedSection] = useState<'source' | 'target' | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      if (!id) {
        notify('Record ID is missing', { type: 'error' });
        navigate('/ConvertCode');
        return;
      }

      try {
        setIsLoading(true);
        const token = localStorage.getItem('token');
        const headers = new Headers({ Accept: 'application/json' });
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }

        const recordResponse = await fetch(`${API_URL}/ConvertCode/${id}`, { headers });
        const recordJson = await recordResponse.json();
        const recordData = recordJson.data || recordJson;

        setRecord(recordData);
        setConvertedCode(recordData.gherkinCode || recordData.convertedCode || '');
        setAiMode(recordData.aiMode || '');
        setPrompt(recordData.prompt || '');
        setCodeType(recordData.codeType || 1);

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

  const handleCopyToClipboard = async (text: string, section: 'source' | 'target') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSection(section);
      setTimeout(() => setCopiedSection(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleSave = async () => {
    if (!convertedCode.trim()) {
      setError('Please enter code');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const updateData = {
        specificationId: record?.specificationId,
        aiMode: aiMode,
        prompt: prompt,
        gherkinCode: convertedCode,
        codeType: codeType,
      };

      const response = await fetch(`${API_URL}/ConvertCode/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(updateData),
      });

      if (response.ok) {
        notify('Record Updated Successfully', { type: 'success' });
        navigate('/ConvertCode');
      } else {
        const errJson = await response.json();
        setError(errJson.message || 'Update failed');
      }
    } catch (err) {
      console.error('Save error:', err);
      setError('Failed to update record: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsSaving(false);
    }
  };

  const getCodeTypeLabel = (type: number) => {
    return type === 2 ? 'Playwright Code' : 'Gherkin Code';
  };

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

  const sourceCode = specification?.code || '';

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
        <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
          Edit ConvertCode Record
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Control Panel */}
      <Paper sx={{ p: 3, mb: 3, background: '#ffffff', border: '1px solid #e5e7eb' }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <TextField
            label="AI Mode"
            value={aiMode}
            onChange={(e) => setAiMode(e.target.value)}
            placeholder="e.g., gpt-4, gpt-3.5"
            sx={{ minWidth: 200 }}
          />
        </Box>

        <Box sx={{ mt: 2 }}>
          <TextField
            fullWidth
            placeholder="Enter conversion prompt (optional)"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            multiline
            rows={2}
            maxRows={6}
            sx={{
              backgroundColor: '#ffffff',
              '& .MuiOutlinedInput-root': {
                color: '#111827',
                '& fieldset': {
                  borderColor: '#d1d5db',
                },
              },
            }}
          />
        </Box>
      </Paper>

      {/* Code Areas - Side by side */}
      <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
        {/* Source Code Editor */}
        <Paper
          sx={{
            flex: 1,
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: '500px',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Z Notation Code</Typography>
            <Box>
              <Tooltip title={copiedSection === 'source' ? 'Copied!' : 'Copy'}>
                <IconButton
                  size="small"
                  onClick={() => handleCopyToClipboard(sourceCode, 'source')}
                >
                  <MdContentCopy />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          <TextField
            fullWidth
            multiline
            minRows={20}
            value={sourceCode}
            placeholder="Z Notation code will appear here..."
            variant="outlined"
            disabled
            sx={{
              flex: 1,
              fontFamily: "'Courier New', monospace",
              fontSize: '13px',
              '& .MuiOutlinedInput-root': {
                fontFamily: "'Courier New', monospace",
                lineHeight: '1.4',
              },
              '& .MuiOutlinedInput-input': {
                lineHeight: '1.4 !important',
                padding: '12px 14px !important',
              },
            }}
          />
        </Paper>

        {/* Converted Code Display */}
        <Paper
          sx={{
            flex: 1,
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: '500px',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              {/* <Typography variant="h6">Code Type</Typography> */}
              <FormControl size="small" sx={{ minWidth: 220 }}>
                <InputLabel>Code Type</InputLabel>
                <Select
                  value={codeType}
                  label="Code Type"
                  onChange={(e) => setCodeType(Number(e.target.value))}
                  sx={{ minWidth: 220 }}
                >
                  <MenuItem value={1}>Gherkin Code</MenuItem>
                  <MenuItem value={2}>Playwright Code</MenuItem>
                </Select>
              </FormControl>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title="Save">
                <span>
                  <Button
                    variant="contained"
                    color="success"
                    size="small"
                    startIcon={<MdSave />}
                    onClick={handleSave}
                    disabled={!convertedCode.trim() || isSaving}
                  >
                    {isSaving ? <CircularProgress size={20} /> : 'Save'}
                  </Button>
                </span>
              </Tooltip>
              <Tooltip title={copiedSection === 'target' ? 'Copied!' : 'Copy'}>
                <IconButton
                  size="small"
                  onClick={() => handleCopyToClipboard(convertedCode, 'target')}
                  disabled={!convertedCode}
                >
                  <MdContentCopy />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          <TextField
            fullWidth
            multiline
            minRows={20}
            value={convertedCode}
            onChange={(e) => setConvertedCode(e.target.value)}
            placeholder={`Enter or paste ${getCodeTypeLabel(codeType)} here...`}
            variant="outlined"
            sx={{
              flex: 1,
              fontFamily: "'Courier New', monospace",
              fontSize: '13px',
              '& .MuiOutlinedInput-root': {
                fontFamily: "'Courier New', monospace",
                lineHeight: '1.4',
              },
              '& .MuiOutlinedInput-input': {
                lineHeight: '1.4 !important',
                padding: '12px 14px !important',
              },
            }}
          />
        </Paper>
      </Box>
    </Container>
  );
};

export default ConvertCodeEdit;
