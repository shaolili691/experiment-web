import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  TextField,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Typography,
  Container,
  CircularProgress,
  Alert,
  Tooltip,
  IconButton,
} from '@mui/material';
import { MdContentCopy, MdRefresh, MdSave } from 'react-icons/md';
import { useNotify, useRedirect } from 'react-admin';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import convertCodeService from '../../services/convertCodeService.ts';

declare const process: {
  env: {
    REACT_APP_API_URL?: string;
  };
};

const ConvertCodeCreate: React.FC = () => {
  const notify = useNotify();
  const redirect = useRedirect();

  // State management
  const [sourceCode, setSourceCode] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [aiModels, setAiModels] = useState<any[]>([]);
  const [aiModelsLoading, setAiModelsLoading] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [convertedCode, setConvertedCode] = useState('');
  const [codeType, setCodeType] = useState<number>(1); // 1 = Gherkin, 2 = Playwright
  const [error, setError] = useState('');
  const [copiedSection, setCopiedSection] = useState<'source' | 'target' | null>(null);
  const [specifications, setSpecifications] = useState<ZNotationCode[]>([]);
  const [selectedSpecificationId, setSelectedSpecificationId] = useState<string>('');
  const [specificationsLoading, setSpecificationsLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load available specifications and AI models on mount
  useEffect(() => {
    const loadSpecifications = async () => {
      setSpecificationsLoading(true);
      const response = await specificationService.getCode();
      
      if (response.success && response.data) {
        const data = Array.isArray(response.data) ? response.data : [response.data];
        setSpecifications(data);
        
        // Auto-select the first (and only) specification
        if (data.length > 0 && data[0].id) {
          const spec = data[0];
          setSelectedSpecificationId(String(spec.id));
          setSourceCode(spec.code || '');
        }
      }
      
      setSpecificationsLoading(false);
    };

    const loadAiModels = async () => {
      try {
        setAiModelsLoading(true);
        const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';
        const token = localStorage.getItem('token');
        const headers = new Headers({ Accept: 'application/json' });
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }

        const response = await fetch(`${apiUrl}/AIModel`, { headers });
        const json = await response.json();
        const models = Array.isArray(json) ? json : (json.data || []);
        setAiModels(models);
        
        // Auto-select the first model if available
        if (models.length > 0) {
          setSelectedModel(models[0].name);
        }
      } catch (error) {
        console.error('Failed to load AI models:', error);
        setAiModels([]);
      } finally {
        setAiModelsLoading(false);
      }
    };

    loadSpecifications();
    loadAiModels();
  }, []);

  // Format Z Notation code
  const formatZNotation = async (code: string): Promise<string> => {
    try {
      const lines = code.split('\n');
      const result: string[] = [];
      let indentLevel = 0;
      const indentChar = '  ';
      let inSchema = false;
      let inPredicate = false;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
          result.push('');
          continue;
        }

        if (/^\[\w+\]$/.test(trimmed)) {
          inSchema = true;
          result.push(trimmed);
          continue;
        }

        if (/^(---|___|=)/.test(trimmed)) {
          inPredicate = true;
          result.push(trimmed);
          continue;
        }

        if (inSchema && /^(\[|where|let|∀|∃|\||end)/.test(trimmed)) {
          if (trimmed === '[' || /^\[\w+\]$/.test(trimmed)) {
            inSchema = false;
            inPredicate = false;
            indentLevel = 0;
          }
        }

        if (inSchema || inPredicate) {
          if (/^\]\s*$/.test(trimmed)) {
            inSchema = false;
            inPredicate = false;
            indentLevel = 0;
            result.push(trimmed);
            continue;
          }

          let currentIndent = indentLevel;

          if (/^[∀∃]/.test(trimmed)) {
            currentIndent = inPredicate ? 1 : 0;
          } else if (/^\|/.test(trimmed)) {
            currentIndent = inPredicate ? 2 : 1;
          } else if (/^where/.test(trimmed)) {
            currentIndent = 0;
            inPredicate = true;
          }

          const formattedLine = indentChar.repeat(currentIndent) + trimmed;
          result.push(formattedLine);
        } else {
          result.push(trimmed);
        }
      }

      let formatted = result.join('\n');
      formatted = formatted.replace(/\n\n\n+/g, '\n\n');
      formatted = formatted.trim();

      return formatted;
    } catch (err) {
      console.error('Z Notation formatting error:', err);
      return code;
    }
  };

  const handleSelectSpecification = (specId: string) => {
    setSelectedSpecificationId(specId);
    const selectedSpec = specifications.find((s) => s.id === specId);
    if (selectedSpec) {
      setSourceCode(selectedSpec.code);
    }
  };

  const handleFormatSource = async () => {
    const formatted = await formatZNotation(sourceCode);
    setSourceCode(formatted);
  };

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
      setError('Please enter Gherkin code');
      return;
    }

    if (!selectedSpecificationId) {
      setError('Please select a specification');
      return;
    }

    if (!selectedModel) {
      setError('Please select an AI model');
      return;
    }

    setSaving(true);
    setError('');

    // Add timeout protection
    const timeoutId = setTimeout(() => {
      setSaving(false);
      setError('Request timeout - backend is not responding.');
    }, 15000);

    try {
      const record = {
        specificationId: selectedSpecificationId,
        gherkinCode: convertedCode,
        codeType: codeType,
        aiMode: selectedModel,
        prompt: prompt,
      };

      console.log('Creating convert code record:', record);
      const response = await convertCodeService.saveRecord(record);

      clearTimeout(timeoutId);

      if (response.success) {
        console.log('Record created successfully:', response.data);
        notify('Record Created Successfully', { type: 'success' });
        redirect('list', 'ConvertCode');
      } else {
        setError(response.error || 'Failed to create record');
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error('Save error:', err);
      setError('Failed to create record: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom sx={{ mb: 4, fontWeight: 'bold' }}>
        Create ConvertCode Record
      </Typography>

      {error && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Control Panel */}
      <Paper sx={{ p: 3, mb: 3, background: '#ffffff', border: '1px solid #e5e7eb' }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <FormControl sx={{ minWidth: 200 }}>
            <InputLabel sx={{ color: '#1f2937' }}>Z Notation Specification</InputLabel>
            <Select
              value={selectedSpecificationId}
              onChange={(e) => handleSelectSpecification(e.target.value)}
              label="Z Notation Specification"
              disabled={specificationsLoading}
              sx={{
                color: '#111827',
                '& .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#d1d5db',
                },
                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#9ca3af',
                },
                '& .MuiSvgIcon-root': {
                  color: '#111827',
                },
              }}
            >
              <MenuItem value="">
                <em>None</em>
              </MenuItem>
              {specifications.map((spec) => (
                <MenuItem key={spec.id} value={spec.id || ''}>
                  {spec.name ? `${spec.id} - ${spec.name}` : `Specification ${spec.id || ''}`}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl sx={{ minWidth: 180 }}>
            <InputLabel sx={{ color: '#1f2937' }}>AI Model</InputLabel>
            <Select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              label="AI Model"
              disabled={aiModelsLoading}
              sx={{
                color: '#111827',
                '& .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#d1d5db',
                },
                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#9ca3af',
                },
                '& .MuiSvgIcon-root': {
                  color: '#111827',
                },
              }}
            >
              <MenuItem value="">
                <em>Select AI Model</em>
              </MenuItem>
              {aiModels.map((model) => (
                <MenuItem key={model.id} value={model.name}>
                  {model.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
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
                '&:hover fieldset': {
                  borderColor: '#9ca3af',
                },
              },
              '& .MuiOutlinedInput-input::placeholder': {
                color: '#6b7280',
                opacity: 1,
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
              <Tooltip title="Format Code">
                <IconButton size="small" onClick={handleFormatSource}>
                  <MdRefresh />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          <TextField
            fullWidth
            multiline
            minRows={20}
            value={sourceCode}
            onChange={(e) => setSourceCode(e.target.value)}
            placeholder="Z Notation code will appear here..."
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
              <Typography variant="h6">Code Type</Typography>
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
                    disabled={!convertedCode.trim() || saving}
                  >
                    {saving ? <CircularProgress size={20} /> : 'Save'}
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
            placeholder="Enter or paste Gherkin code here..."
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

export default ConvertCodeCreate;
