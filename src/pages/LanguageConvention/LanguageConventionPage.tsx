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
  Chip,
} from '@mui/material';
import { MdContentCopy, MdRefresh, MdFileDownload, MdSave } from 'react-icons/md';
import conversionService, { ConversionRequest } from '../../services/conversionService.ts';
import vscodeIntegrationService from '../../services/vscodeIntegrationService.ts';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import convertCodeService from '../../services/convertCodeService.ts';
import './LanguageConventionPage.css';

const PROGRAMMING_LANGUAGES = [
  { id: 'gherkin', label: 'Gherkin' },
];

const LanguageConventionPage: React.FC = () => {
  const [sourceCode, setSourceCode] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [aiModels, setAiModels] = useState<any[]>([]);
  const [aiModelsLoading, setAiModelsLoading] = useState(true);
  const [targetLanguage, setTargetLanguage] = useState('gherkin');
  const [prompt, setPrompt] = useState('');
  const [convertedCode, setConvertedCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const [copiedSection, setCopiedSection] = useState<'source' | 'target' | null>(null);
  const [specifications, setSpecifications] = useState<ZNotationCode[]>([]);
  const [selectedSpecificationId, setSelectedSpecificationId] = useState<string>('');
  const [specificationsLoading, setSpecificationsLoading] = useState(true);
  const isVSCodeEnv = vscodeIntegrationService.isAvailable();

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

  const handleSelectSpecification = (specId: string) => {
    setSelectedSpecificationId(specId);
    const selectedSpec = specifications.find((s) => s.id === specId);
    if (selectedSpec) {
      setSourceCode(selectedSpec.code);
    }
  };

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

        // Skip empty lines
        if (!trimmed) {
          result.push('');
          continue;
        }

        // Detect schema declarations: [SchemaName]
        if (/^\[\w+\]$/.test(trimmed)) {
          inSchema = true;
          result.push(trimmed);
          continue;
        }

        // Detect schema separator (--- or ___)
        if (/^(---|___|=)/.test(trimmed)) {
          inPredicate = true;
          result.push(trimmed);
          continue;
        }

        // Detect schema end
        if (inSchema && /^(\[|where|let|∀|∃|\||end)/.test(trimmed)) {
          if (trimmed === '[' || /^\[\w+\]$/.test(trimmed)) {
            inSchema = false;
            inPredicate = false;
            indentLevel = 0;
          }
        }

        // Inside schema or predicate section
        if (inSchema || inPredicate) {
          // Check for closing bracket
          if (/^\]\s*$/.test(trimmed)) {
            inSchema = false;
            inPredicate = false;
            indentLevel = 0;
            result.push(trimmed);
            continue;
          }

          // Variable declarations or constraints
          let currentIndent = indentLevel;

          // Lines starting with ∀ or ∃ get same indent
          if (/^[∀∃]/.test(trimmed)) {
            currentIndent = inPredicate ? 1 : 0;
          }
          // Lines with | (conjunction) get extra indent
          else if (/^\|/.test(trimmed)) {
            currentIndent = inPredicate ? 2 : 1;
          }
          // Lines with where clause
          else if (/^where/.test(trimmed)) {
            currentIndent = 0;
            inPredicate = true;
          }

          const formattedLine = indentChar.repeat(currentIndent) + trimmed;
          result.push(formattedLine);
        } else {
          // Outside schema - apply basic formatting
          result.push(trimmed);
        }
      }

      // Join and clean up
      let formatted = result.join('\n');
      // Remove multiple consecutive blank lines
      formatted = formatted.replace(/\n\n\n+/g, '\n\n');
      formatted = formatted.trim();

      return formatted;
    } catch (err) {
      console.error('Z Notation formatting error:', err);
      return code;
    }
  };

  // Format/beautify code with comprehensive cleaning
  const formatCode = async (code: string): Promise<string> => {
    try {
      // Phase 1: Process lines while preserving line continuations (\)
      const lines = code.split('\n');
      const processedLines: string[] = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmedEnd = line.trimEnd(); // Only remove trailing whitespace

        // Check if line ends with backslash (line continuation)
        if (trimmedEnd.endsWith('\\')) {
          // Keep this line as-is with its backslash, preserve the newline
          processedLines.push(trimmedEnd);
        } else if (trimmedEnd.endsWith('\\\\')) {
          // Line ends with double backslash (escaped backslash before newline)
          // Treat as continuation - don't merge
          processedLines.push(trimmedEnd);
        } else {
          // Normal line - add with trailing whitespace removed
          processedLines.push(trimmedEnd);
        }
      }

      // Phase 2: Remove trailing whitespace and collapse multiple blank lines
      let cleaned = processedLines
        .join('\n')
        // Replace multiple consecutive blank lines with single blank line
        // But preserve blank lines that are part of code structure
        .replace(/\n\n\n+/g, '\n\n')
        .trim();

      // Phase 3: Split and reformat with proper indentation
      const formattedLines = cleaned.split('\n');
      const result: string[] = [];
      let indentLevel = 0;
      const indentChar = '  '; // 2-space indent

      for (let i = 0; i < formattedLines.length; i++) {
        const line = formattedLines[i];
        const trimmed = line.trim();

        // Skip empty lines but keep them
        if (!trimmed) {
          result.push('');
          continue;
        }

        // Check if this line is a continuation of previous line (starts with continuation)
        const isPrevContinuation =
          i > 0 && formattedLines[i - 1].trimEnd().endsWith('\\');

        // If previous line ended with backslash, this line is continuation
        // Apply continuation indent (one level deeper than current)
        let currentIndent = indentLevel;
        if (isPrevContinuation && i > 0) {
          // Count the initial indent from the continuation line
          const prevLine = formattedLines[i - 1].trim();
          if (prevLine) {
            currentIndent = indentLevel + 1;
          }
        }

        // Check if line starts with closing brace (decrease indent before)
        if (/^[})]\]/.test(trimmed)) {
          currentIndent = Math.max(0, indentLevel - 1);
        }

        // Add formatted line with proper indentation
        const formattedLine = indentChar.repeat(currentIndent) + trimmed;
        result.push(formattedLine);

        // Update indent level for next line (only if not a continuation)
        if (!trimmed.endsWith('\\') && !trimmed.endsWith('\\\\')) {
          // Count braces/brackets
          const openBraces = (trimmed.match(/[{([]/g) || []).length;
          const closeBraces = (trimmed.match(/[})\]]/g) || []).length;

          // Adjust indent level
          indentLevel = Math.max(0, indentLevel - closeBraces);
          indentLevel += openBraces;
        }
      }

      // Phase 4: Final cleanup - add space after keywords
      let formatted = result.join('\n');

      const keywords = ['if', 'for', 'while', 'switch', 'catch', 'function', 'return'];
      keywords.forEach((keyword) => {
        const regex = new RegExp(`\\b${keyword}(?=[\\(\\[]|$)`, 'g');
        formatted = formatted.replace(regex, `${keyword} `);
      });

      // Clean up any double spaces created by keyword spacing
      formatted = formatted.replace(/([^\s\\])\s{2,}(?!\\)/g, '$1 ');

      return formatted;
    } catch (err) {
      console.error('Formatting error:', err);
      return code;
    }
  };

  const handleFormatSource = async () => {
    let formatted: string;
    formatted = await formatZNotation(sourceCode);
    setSourceCode(formatted);
  };

  const handleConvert = async () => {
    if (!sourceCode.trim()) {
      setError('Please enter source code');
      return;
    }

    if (!prompt.trim()) {
      setError('Please enter a conversion prompt');
      return;
    }

    if (!selectedModel) {
      setError('Please select an AI model');
      return;
    }

    setLoading(true);
    setError('');
    setConvertedCode('');

    // Add timeout protection
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setError('Request timeout - backend is not responding. Please check if the API server is running.');
    }, 35000); // 35 second timeout (slightly more than axios timeout)

    try {
      let response;

      // Use VS Code Copilot Chat if available
      if (isVSCodeEnv) {
        response = await vscodeIntegrationService.convertWithCopilot({
          prompt,
          sourceCode,
          targetLanguage,
        });

        if (response.isVSCodeEnvironment && response.success && response.data) {
          // Format the converted code
          const formatted = await formatCode(response.data);
          setConvertedCode(formatted);
        } else {
          setError(response.error || 'Conversion with Copilot failed');
        }
      } else {
        // Use backend API service for regular environments
        const request: ConversionRequest = {
          sourceCode,
          targetLanguage,
          aiModel: selectedModel,
          customPrompt: prompt,
        };

        console.log('Converting code with request:', request);
        response = await conversionService.convertCode(request);

        if (response.success && response.data) {
          const formatted = await formatCode(response.data);
          setConvertedCode(formatted);
        } else {
          setError(response.error || 'Conversion failed');
        }
      }
    } catch (err) {
      console.error('Conversion error:', err);
      setError(err instanceof Error ? err.message : 'An error occurred during conversion');
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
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

  const handleDownloadCode = (code: string, filename: string) => {
    const element = document.createElement('a');
    element.setAttribute(
      'href',
      'data:text/plain;charset=utf-8,' + encodeURIComponent(code)
    );
    element.setAttribute('download', filename);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleReset = () => {
    setSourceCode('');
    setConvertedCode('');
    setPrompt('');
    setError('');
  };

  const handleRecord = async () => {
    if (!convertedCode.trim()) {
      setError('No Gherkin code to record');
      return;
    }

    if (!selectedSpecificationId) {
      setError('Please select a specification first');
      return;
    }

    setRecording(true);
    setError('');

    // Add timeout protection
    const timeoutId = setTimeout(() => {
      setRecording(false);
      setError('Request timeout - backend is not responding. Please check if the API server is running.');
    }, 15000); // 15 second timeout

    try {
      const record = {
        specificationId: selectedSpecificationId,
        gherkinCode: convertedCode,
        aiMode: selectedModel,
        prompt: prompt,
      };

      console.log('Recording convert code:', record);
      const response = await convertCodeService.saveRecord(record);

      clearTimeout(timeoutId);

      if (response.success) {
        console.log('Record saved successfully:', response.data);
        // Show success feedback
        setCopiedSection('target');
        setTimeout(() => setCopiedSection(null), 2000);
      } else {
        setError(response.error || 'Failed to record code');
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error('Record error:', err);
      setError('Failed to record code: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setRecording(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom sx={{ mb: 4, fontWeight: 'bold' }}>
        Language Convention Converter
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
                  {`Specification ${spec.id || ''}`}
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

          {isVSCodeEnv && (
            <Chip
              label="Using VS Code Copilot"
              size="small"
              variant="outlined"
              sx={{
                backgroundColor: '#dbeafe',
                borderColor: '#0284c7',
                color: '#0c4a6e',
                fontSize: '12px',
              }}
            />
          )}

          <FormControl sx={{ minWidth: 180 }}>
            <InputLabel sx={{ color: '#1f2937' }}>Target Language</InputLabel>
            <Select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              label="Target Language"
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
              {PROGRAMMING_LANGUAGES.map((lang) => (
                <MenuItem key={lang.id} value={lang.id}>
                  {lang.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Button
            variant="contained"
            color="primary"
            onClick={handleConvert}
            disabled={loading}
            sx={{ fontWeight: 'bold' }}
          >
            {loading ? <CircularProgress size={24} /> : 'Convert'}
          </Button>

          <Button
            variant="outlined"
            size="small"
            onClick={handleReset}
            sx={{ color: '#111827', borderColor: '#d1d5db' }}
          >
            Reset
          </Button>
        </Box>

        <Box sx={{ mt: 2 }}>
          <TextField
            fullWidth
            placeholder="Enter conversion prompt (e.g., 'Convert to async/await pattern')"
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
            placeholder="Paste your source code here..."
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
            <Typography variant="h6">
              Gherkin Code {loading && <CircularProgress size={20} sx={{ ml: 1 }} />}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title="Record">
                <span>
                  <Button
                    variant="contained"
                    color="success"
                    size="small"
                    startIcon={<MdSave />}
                    onClick={handleRecord}
                    disabled={!convertedCode.trim() || recording}
                  >
                    {recording ? <CircularProgress size={20} /> : 'Record'}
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
              <Tooltip title="Download">
                <IconButton
                  size="small"
                  onClick={() =>
                    handleDownloadCode(
                      convertedCode,
                      `converted-code.${getFileExtension(targetLanguage)}`
                    )
                  }
                  disabled={!convertedCode}
                >
                  <MdFileDownload />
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
            placeholder="Converted code will appear here..."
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

function getFileExtension(language: string): string {
  const extensions: Record<string, string> = {
    javascript: 'js',
    typescript: 'ts',
    python: 'py',
    java: 'java',
    csharp: 'cs',
    cpp: 'cpp',
    go: 'go',
    rust: 'rs',
    'z-notation': 'zed',
    gherkin: 'feature',
  };
  return extensions[language] || 'txt';
}

export default LanguageConventionPage;
