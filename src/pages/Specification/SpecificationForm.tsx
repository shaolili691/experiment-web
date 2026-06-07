import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import  { ZNotationCode } from '../../services/specificationService.ts';

interface SpecificationFormProps {
  title: string;
  value: ZNotationCode;
  readOnly?: boolean;
  saving?: boolean;
  onChange?: (next: ZNotationCode) => void;
  onSubmit?: () => void;
  onCancel: () => void;
  submitLabel?: string;
}

/**
 * Industrial-grade CodeFormatter supporting Z Notation, Gherkin, C#, JSON
 * Features: Auto-indentation, brace/bracket/parenthesis matching, LLM output cleanup
 */
const formatCode = async (code: string): Promise<string> => {
  try {
    // Step 1: Clean LLM artifacts
    let cleaned = code
      .replace(/^```[a-zA-Z]*\s*/gm, '') // Remove markdown code blocks
      .replace(/^```\s*$/gm, '')
      .replace(/^```/g, '')
      .replace(/^<.*?>\s*/gm, '') // Remove XML-like tags
      .replace(/^\*\*\*.*?\*\*\*\s*/gm, '') // Remove markdown emphasis
      .replace(/^---+\s*$/gm, '') // Remove horizontal rules
      .trim();

    const lines = cleaned.split('\n');
    const result: string[] = [];
    let indentLevel = 0;
    const indentChar = '  '; // 2 spaces

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();

      // Skip empty lines
      if (!line) continue;

      // Detect format type for smart indentation
      const isZNotation = /^(\[|\]|\\begin|\\end|[a-zA-Z_]\w*\s*[|:=])/.test(line);
      const isGherkin = /^(Given|When|Then|And|Or|Feature|Scenario|Background)\b/i.test(line);
      const isCSharp = /^(public|private|protected|class|namespace|using|foreach|if|else|for|while|\{|\}|\})/.test(line);

      // Handle closing brackets
      if (/^[\]})]/.test(line)) {
        indentLevel = Math.max(0, indentLevel - 1);
      }

      // Handle Z Notation structural lines
      if (isZNotation) {
        // Schema opening
        if (/^(\[|\\begin\{schema\}|\\begin\{zed\})/i.test(line)) {
          result.push(indentChar.repeat(indentLevel) + line);
          indentLevel++;
          continue;
        }
        // Schema closing
        if (/^(\]|\\end\{schema\}|\\end\{zed\})/i.test(line)) {
          indentLevel = Math.max(0, indentLevel - 1);
          result.push(indentChar.repeat(indentLevel) + line);
          continue;
        }
        // Vertical separator (predicates)
        if (/^\|/.test(line)) {
          const currentIndent = Math.max(0, indentLevel - 1);
          result.push(indentChar.repeat(currentIndent) + line);
          continue;
        }
        // Horizontal separators
        if (/^(---|___|===)/.test(line)) {
          const currentIndent = Math.max(0, indentLevel - 1);
          result.push(indentChar.repeat(currentIndent) + line);
          continue;
        }
        // where clause (resets to base level)
        if (/^where\b/i.test(line)) {
          indentLevel = Math.max(0, indentLevel - 1);
          result.push(indentChar.repeat(indentLevel) + line);
          indentLevel++;
          continue;
        }
        // Quantifiers (forall, exists)
        if (/^(forall|exists|∀|∃)/i.test(line)) {
          result.push(indentChar.repeat(indentLevel) + line);
          continue;
        }
      }

      // Handle Gherkin indentation
      if (isGherkin) {
        if (/^(Feature|Scenario)\b/i.test(line)) {
          indentLevel = 0;
        } else if (/^(Given|When|Then|And|Or)\b/i.test(line)) {
          indentLevel = 1;
        }
      }

      // Handle C# and generic code indentation
      if (isCSharp || /^\{/.test(line)) {
        result.push(indentChar.repeat(indentLevel) + line);
        if (/\{$/.test(line)) indentLevel++;
      } else if (/^\}/.test(line)) {
        indentLevel = Math.max(0, indentLevel - 1);
        result.push(indentChar.repeat(indentLevel) + line);
      } else {
        // Generic line
        result.push(indentChar.repeat(indentLevel) + line);
        // Track bracket depth for smart indentation
        const openCount = (line.match(/[{[(]/g) || []).length;
        const closeCount = (line.match(/[}\])]/g) || []).length;
        indentLevel += openCount - closeCount;
        indentLevel = Math.max(0, indentLevel);
      }
    }

    return result.join('\n').trim();
  } catch (error) {
    console.error('Code formatting error:', error);
    return code;
  }
};

const SpecificationForm: React.FC<SpecificationFormProps> = ({
  title,
  value,
  readOnly = false,
  saving = false,
  onChange,
  onSubmit,
  onCancel,
  submitLabel = 'Save',
}) => {
  const [formatting, setFormatting] = useState(false);

  const canSubmit = useMemo(() => {
    if (readOnly) {
      return false;
    }
    return !!value.name?.trim() && !!value.code?.trim();
  }, [readOnly, value.name, value.code]);

  const handleFormat = async () => {
    if (!onChange || readOnly || !value.code?.trim()) {
      return;
    }

    setFormatting(true);
    
    try {
      // Fallback to client-side formatting
      const formatted = await formatCode(value.code);
      onChange({ ...value, code: formatted });
    } catch (error) {
      console.error('Format error:', error);
      // Fallback to client-side formatting
      const formatted = await formatCode(value.code);
      onChange({ ...value, code: formatted });
    } finally {
      setFormatting(false);
    }
  };

  return (
    <Paper sx={{ p: 3, border: '1px solid #e5e7eb' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">{title}</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {!readOnly && (
            <Button
              variant="outlined"
              onClick={handleFormat}
              disabled={formatting || !value.code?.trim()}
            >
              {formatting ? <CircularProgress size={18} /> : 'Format Code'}
            </Button>
          )}
          <Button variant="outlined" onClick={onCancel}>
            {readOnly ? 'Back' : 'Cancel'}
          </Button>
          {!readOnly && onSubmit && (
            <Button variant="contained" onClick={onSubmit} disabled={saving || !canSubmit}>
              {saving ? <CircularProgress size={18} /> : submitLabel}
            </Button>
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mb: 2 }}>
        <TextField
          label="Name"
          value={value.name || ''}
          onChange={(e) => onChange?.({ ...value, name: e.target.value })}
          disabled={readOnly}
          fullWidth
          required
        />
        <TextField
          label="Description"
          value={value.description || ''}
          onChange={(e) => onChange?.({ ...value, description: e.target.value })}
          disabled={readOnly}
          fullWidth
        />
      </Box>

      <TextField
        fullWidth
        multiline
        minRows={18}
        label="Code"
        value={value.code || ''}
        onChange={(e) => onChange?.({ ...value, code: e.target.value })}
        disabled={readOnly}
        variant="outlined"
        sx={{
          '& .MuiInputBase-root': {
            fontFamily: "Consolas, 'Courier New', Menlo, monospace",
            fontSize: '12px',
            lineHeight: '1.15',
            alignItems: 'flex-start',
          },
          '& .MuiInputBase-inputMultiline': {
            padding: '6px 10px',
            letterSpacing: '0',
          },
          '& textarea': {
            lineHeight: '1.15 !important',
          },
        }}
      />
    </Paper>
  );
};

export default SpecificationForm;
