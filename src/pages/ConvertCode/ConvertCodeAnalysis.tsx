import React, { useState, useMemo, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  FormControlLabel,
  Checkbox,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Typography,
  Paper,
} from '@mui/material';
import { useDataProvider } from 'react-admin';
import { useEffect } from 'react';

interface ConvertCodeRecord {
  id: string | number;
  prompt: string;
  gherkinCode?: string;
  convertedCode?: string;
  aiMode?: string;
  createdAt?: string;
}

interface LineDiff {
  line: string;
  type: 'same' | 'different';
  index: number;
  matchedLineIndex?: number; // Index of matched line in other side
  matchedLine?: string; // The actual matched line content
  leftWordDiffs?: WordDiff[]; // Word diffs for left side
  rightWordDiffs?: WordDiff[]; // Word diffs for right side
}

interface WordDiff {
  word: string;
  type: 'same' | 'left-only' | 'right-only'; // same, left unique (green), right unique (red)
}

interface GherkinBlock {
  type: string; // Feature, Scenario, Background, Examples, etc.
  name: string; // The name/description of the block
  startLine: number;
  endLine: number;
  content: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

// Parse Gherkin content into blocks
const parseGherkinBlocks = (content: string): GherkinBlock[] => {
  const lines = content.split('\n');
  const blocks: GherkinBlock[] = [];
  let currentBlock: Partial<GherkinBlock> | null = null;
  const blockKeywords = [
    'Feature',
    'Background',
    'Scenario',
    'Scenario Outline',
    'Examples',
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Check if line starts with a keyword (support both ':' and ' -' separators)
    let matchedKeyword: string | undefined;
    let blockName = '';

    for (const kw of blockKeywords) {
      // Try matching with ':' separator
      const colonMatch = line.match(new RegExp(`^${kw}:\\s*(.*)$`));
      if (colonMatch) {
        matchedKeyword = kw;
        blockName = colonMatch[1];
        break;
      }
      
      // Try matching with ' -' separator
      const dashMatch = line.match(new RegExp(`^${kw}\\s*-\\s*(.*)$`));
      if (dashMatch) {
        matchedKeyword = kw;
        blockName = dashMatch[1];
        break;
      }
      
      // Try matching with just space separator
      if (line.startsWith(kw + ' ') && !colonMatch && !dashMatch) {
        matchedKeyword = kw;
        blockName = line.substring(kw.length).trim();
        if (blockName.startsWith(':') || blockName.startsWith('-')) {
          blockName = blockName.substring(1).trim();
        }
        break;
      }
    }

    if (matchedKeyword) {
      // If it's an Examples block, don't create a new block - it will be merged with previous Scenario
      if (matchedKeyword === 'Examples') {
        // Continue to current block, Examples will be included in the Scenario content
        continue;
      }

      // Save previous block
      if (currentBlock) {
        const blockContent = lines
          .slice(currentBlock.startLine, i)
          .join('\n');
        blocks.push({
          type: currentBlock.type!,
          name: currentBlock.name!,
          startLine: currentBlock.startLine!,
          endLine: i,
          content: blockContent,
        });
      }

      // Start new block
      currentBlock = {
        type: matchedKeyword,
        name: blockName,
        startLine: i,
      };
    }
  }

  // Save last block
  if (currentBlock) {
    const blockContent = lines
      .slice(currentBlock.startLine, lines.length)
      .join('\n');
    blocks.push({
      type: currentBlock.type!,
      name: currentBlock.name!,
      startLine: currentBlock.startLine!,
      endLine: lines.length,
      content: blockContent,
    });
  }

  return blocks;
};

// Normalize text: remove special characters and extra spaces
const normalizeText = (text: string): string => {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')  // Remove special characters
    .replace(/\s+/g, ' ')       // Normalize spaces
    .trim();
};

// Extract key words from text (remove common filler words)
const extractKeyWords = (text: string): string[] => {
  const fillerWords = [
    'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'from',
    'by', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'when', 'that', 'this', 'these', 'those', 'it', 'its',
  ];
  
  const normalized = normalizeText(text);
  const words = normalized
    .split(/\s+/)
    .filter((w) => w.length > 0 && !fillerWords.includes(w));
  
  return words;
};

// Calculate similarity score between two strings with keyword matching
const calculateSimilarity = (str1: string, str2: string): number => {
  // Normalize both strings (remove special characters)
  const s1 = normalizeText(str1);
  const s2 = normalizeText(str2);

  if (s1 === s2) return 1;

  // Extract keywords
  const keys1 = extractKeyWords(str1);
  const keys2 = extractKeyWords(str2);

  // Check if word sets are identical (order-insensitive)
  const sortedKeys1 = [...keys1].sort().join(' ');
  const sortedKeys2 = [...keys2].sort().join(' ');
  if (sortedKeys1 === sortedKeys2 && sortedKeys1.length > 0) {
    return 0.95; // High similarity if same words in different order
  }

  // If one is substring of the other (or vice versa), high similarity
  if (s1.includes(s2) || s2.includes(s1)) {
    return 0.9;
  }

  // Check keyword overlap
  const commonKeys = keys1.filter((k) => keys2.includes(k));
  const keywordSimilarity =
    keys1.length > 0 && keys2.length > 0
      ? (commonKeys.length * 2) / (keys1.length + keys2.length)
      : 0;

  // Levenshtein distance on normalized text
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;

  if (longer.length === 0) return 1;

  const editDistance = getEditDistance(longer, shorter);
  const editSimilarity = 1 - editDistance / longer.length;

  // Combine both metrics (weighted average: keyword 70%, edit 30%)
  // Increase keyword weight to prioritize semantic similarity
  return keywordSimilarity * 0.7 + editSimilarity * 0.3;
};

// Calculate Levenshtein distance
const getEditDistance = (s1: string, s2: string): number => {
  const costs = [];
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0) {
        costs[j] = j;
      } else if (j > 0) {
        let newValue = costs[j - 1];
        if (s1.charAt(i - 1) !== s2.charAt(j - 1)) {
          newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
        }
        costs[j - 1] = lastValue;
        lastValue = newValue;
      }
    }
    if (i > 0) costs[s2.length] = lastValue;
  }
  return costs[s2.length];
};

// Check if two strings have at least one common word
const hasCommonWord = (str1: string, str2: string): boolean => {
  const normalized1 = normalizeText(str1);
  const normalized2 = normalizeText(str2);

  // If normalized names are identical (including both empty), treat as common
  if (normalized1 === normalized2) {
    return true;
  }

  const words1 = extractKeyWords(str1);
  const words2 = extractKeyWords(str2);
  return words1.some(w => words2.includes(w));
};

// Find similar blocks between two lists with similarity scoring
const findMatchingBlocksWithScores = (
  sourceBlocks: GherkinBlock[],
  targetBlocks: GherkinBlock[]
): Map<number, { block: GherkinBlock; similarity: number }> => {
  const matches = new Map<number, { block: GherkinBlock; similarity: number }>();
  const usedTargets = new Set<number>();

  for (let i = 0; i < sourceBlocks.length; i++) {
    const sourceBlock = sourceBlocks[i];
    let bestMatch: { index: number; block: GherkinBlock; similarity: number } | null =
      null;

    for (let j = 0; j < targetBlocks.length; j++) {
      if (usedTargets.has(j)) continue;

      const targetBlock = targetBlocks[j];

      // Must be same type
      if (sourceBlock.type !== targetBlock.type) continue;

      // Check if they have at least one common word
      const hasCommon = hasCommonWord(sourceBlock.name, targetBlock.name);
      
      // If no common words, skip this pair
      if (!hasCommon) continue;

      // Calculate similarity
      const similarity = calculateSimilarity(sourceBlock.name, targetBlock.name);

      // Match if has common words (no minimum similarity threshold)
      if (!bestMatch || similarity > bestMatch.similarity) {
        bestMatch = { index: j, block: targetBlock, similarity };
      }
    }

    if (bestMatch) {
      matches.set(i, { block: bestMatch.block, similarity: bestMatch.similarity });
      usedTargets.add(bestMatch.index);
    }
  }

  return matches;
};

// Word-level diff - generates diffs for both left and right sides
// Improved algorithm: marks words as 'same' if they exist in both sides (regardless of position)
const diffWordsInLineBothSides = (
  line1: string, 
  line2: string
): { leftDiffs: WordDiff[]; rightDiffs: WordDiff[] } => {
  // Split lines into words (keeping spaces)
  const words1 = line1.split(/(\s+)/);
  const words2 = line2.split(/(\s+)/);
  
  if (line1 === line2) {
    return {
      leftDiffs: words1.map((w) => ({ word: w, type: 'same' as const })),
      rightDiffs: words2.map((w) => ({ word: w, type: 'same' as const }))
    };
  }

  // Extract non-space words for comparison
  const nonSpaceWords1 = words1.filter(w => w.trim() !== '');
  const nonSpaceWords2 = words2.filter(w => w.trim() !== '');
  
  // Create sets to track which words exist on both sides
  const wordsSet1 = new Set(nonSpaceWords1);
  const wordsSet2 = new Set(nonSpaceWords2);
  
  // Track which words have been matched (for cases with duplicates)
  const used2 = new Map<string, number>(); // word -> count of times used
  nonSpaceWords2.forEach(w => {
    used2.set(w, 0);
  });
  
  // Process left side words
  const leftDiffs: WordDiff[] = words1.map(word => {
    if (word.trim() === '') {
      // Preserve spaces as-is
      return { word, type: 'same' as const };
    }
    
    // Check if this word exists in right side and hasn't been fully matched
    if (wordsSet2.has(word)) {
      const usedCount = used2.get(word) || 0;
      const totalCount = nonSpaceWords2.filter(w => w === word).length;
      
      if (usedCount < totalCount) {
        used2.set(word, usedCount + 1);
        return { word, type: 'same' as const };
      }
    }
    
    return { word, type: 'left-only' as const };
  });
  
  // Reset tracking for right side
  const used1 = new Map<string, number>();
  nonSpaceWords1.forEach(w => {
    used1.set(w, 0);
  });
  
  // Process right side words
  const rightDiffs: WordDiff[] = words2.map(word => {
    if (word.trim() === '') {
      // Preserve spaces as-is
      return { word, type: 'same' as const };
    }
    
    // Check if this word exists in left side and hasn't been fully matched
    if (wordsSet1.has(word)) {
      const usedCount = used1.get(word) || 0;
      const totalCount = nonSpaceWords1.filter(w => w === word).length;
      
      if (usedCount < totalCount) {
        used1.set(word, usedCount + 1);
        return { word, type: 'same' as const };
      }
    }
    
    return { word, type: 'right-only' as const };
  });

  return { leftDiffs, rightDiffs };
};

// Calculate line similarity using Levenshtein distance
const calculateLineSimilarity = (line1: string, line2: string): number => {
  const s1 = line1.trim();
  const s2 = line2.trim();
  
  if (s1 === s2) return 1;
  if (s1.length === 0 && s2.length === 0) return 1;
  if (s1.length === 0 || s2.length === 0) return 0;
  
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  
  const editDistance = getEditDistance(longer, shorter);
  return 1 - editDistance / longer.length;
};

// Line-level diff with smart line matching based on similarity (left as baseline)
const diffLineLevel = (text1: string, text2: string): LineDiff[] => {
  const lines1 = text1.split('\n');
  const lines2 = text2.split('\n');
  
  if (text1 === text2) {
    const sameDiffs = lines1[0]?.split(/(\s+)/).map(w => ({ word: w, type: 'same' as const })) || [];
    return lines1.map((line, idx) => ({ 
      line, 
      type: 'same' as const, 
      index: idx,
      matchedLineIndex: idx,
      matchedLine: lines2[idx],
      leftWordDiffs: line.split(/(\s+)/).map(w => ({ word: w, type: 'same' as const })),
      rightWordDiffs: lines2[idx]?.split(/(\s+)/).map(w => ({ word: w, type: 'same' as const })) || sameDiffs
    }));
  }

  const result: LineDiff[] = [];
  const usedLines2 = new Set<number>();
  
  // For each line in text1 (left side as baseline), find best matching line in text2
  for (let i = 0; i < lines1.length; i++) {
    const line1 = lines1[i];
    let bestMatch: { index: number; similarity: number; line: string } | null = null;
    
    // Find most similar line in text2
    for (let j = 0; j < lines2.length; j++) {
      if (usedLines2.has(j)) continue;
      
      const similarity = calculateLineSimilarity(line1, lines2[j]);
      
      // Consider it a match if similarity > 30%
      if (similarity > 0.3) {
        if (!bestMatch || similarity > bestMatch.similarity) {
          bestMatch = { index: j, similarity, line: lines2[j] };
        }
      }
    }
    
    if (bestMatch && bestMatch.similarity > 0.98) {
      // Lines are essentially the same
      const sameDiffs = line1.split(/(\s+)/).map(w => ({ word: w, type: 'same' as const }));
      result.push({
        line: line1,
        type: 'same',
        index: i,
        matchedLineIndex: bestMatch.index,
        matchedLine: bestMatch.line,
        leftWordDiffs: sameDiffs,
        rightWordDiffs: bestMatch.line.split(/(\s+)/).map(w => ({ word: w, type: 'same' as const }))
      });
      usedLines2.add(bestMatch.index);
    } else if (bestMatch) {
      // Lines are similar but different - compute word diff for both sides
      const { leftDiffs, rightDiffs } = diffWordsInLineBothSides(line1, bestMatch.line);
      result.push({
        line: line1,
        type: 'different',
        index: i,
        matchedLineIndex: bestMatch.index,
        matchedLine: bestMatch.line,
        leftWordDiffs: leftDiffs,
        rightWordDiffs: rightDiffs
      });
      usedLines2.add(bestMatch.index);
    } else {
      // No match found - all words in left are unique
      result.push({
        line: line1,
        type: 'different',
        index: i,
        leftWordDiffs: line1.split(/(\s+)/).map(w => ({ word: w, type: 'left-only' as const })),
        rightWordDiffs: [] // No matching line on right
      });
    }
  }
  
  return result;
};


const SideBySideBlockComparison: React.FC<{
  block1?: GherkinBlock; // Make block1 optional
  block2?: GherkinBlock; // Make block2 optional
  similarity?: number;
  showDifferences?: boolean; // Show color-coded differences
}> = ({ block1, block2, similarity = 0, showDifferences = false }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  // Generate line diff based on left side (block1) as baseline
  const lineDiff1 = useMemo(
    () => (block1 && block2) ? diffLineLevel(block1.content, block2.content) : [],
    [block1, block2]
  );

  const sameCounts = useMemo(() => {
    if (!block1 || !block2) {
      const lines1 = block1 ? block1.content.split('\n').length : 0;
      const lines2 = block2 ? block2.content.split('\n').length : 0;
      return { same1: 0, same2: 0, total1: lines1, total2: lines2, samePercentage: 0 };
    }
    const same1 = lineDiff1.filter((l) => l.type === 'same').length;
    const same2 = same1; // Both sides have same count when lines match
    const total1 = lineDiff1.length;
    const total2 = lineDiff1.filter(l => l.matchedLine).length; // Count matched lines on right
    const samePercentage = Math.round(
      ((same1 + same2) / (total1 + total2)) * 100
    );
    return { same1, same2, total1, total2, samePercentage };
  }, [lineDiff1, block1, block2]);

  // Render text with optional word-level color-coded differences
  const RenderText: React.FC<{ 
    text?: string; 
    lineDiff?: LineDiff[]; 
    isLeftSide?: boolean 
  }> = ({ 
    text, 
    lineDiff, 
    isLeftSide = true 
  }) => {
    if (!text) {
      return (
        <Box sx={{ color: '#999', fontStyle: 'italic', fontSize: '12px', p: 2 }}>
          No content
        </Box>
      );
    }

    // If not showing differences or no diff data, render plain text
    if (!showDifferences || !lineDiff || lineDiff.length === 0) {
      const lines = text.split('\n');
      return (
        <Box>
          {lines.map((line, idx) => (
            <Box key={idx} sx={{ fontFamily: 'monospace', fontSize: '12px', p: '2px 4px', mb: '1px' }}>
              {line}
            </Box>
          ))}
        </Box>
      );
    }

    // Render with word-level highlighting for differences
    return (
      <Box>
        {lineDiff.map((lineObj, idx) => {
          // Choose the appropriate word diffs based on which side we're rendering
          const wordDiffs = isLeftSide ? lineObj.leftWordDiffs : lineObj.rightWordDiffs;
          const displayLine = isLeftSide ? lineObj.line : (lineObj.matchedLine || '');
          
          if (lineObj.type === 'same') {
            // Same line - no highlighting
            return (
              <Box 
                key={idx} 
                sx={{ 
                  fontFamily: 'monospace', 
                  fontSize: '12px', 
                  p: '2px 4px', 
                  mb: '1px' 
                }}
              >
                {displayLine}
              </Box>
            );
          } else {
            // Different line - highlight different words
            if (!wordDiffs || wordDiffs.length === 0) {
              // No word diffs available
              if (!displayLine) {
                // No matching line on this side
                return (
                  <Box
                    key={idx}
                    sx={{
                      fontFamily: 'monospace',
                      fontSize: '12px',
                      p: '2px 4px',
                      mb: '1px',
                      color: '#999',
                      fontStyle: 'italic'
                    }}
                  >
                    (no matching line)
                  </Box>
                );
              }
              return (
                <Box
                  key={idx}
                  sx={{
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    p: '2px 4px',
                    mb: '1px',
                  }}
                >
                  {displayLine}
                </Box>
              );
            }
            
            // Render with word-level highlighting
            return (
              <Box
                key={idx}
                sx={{
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  p: '2px 4px',
                  mb: '1px',
                }}
              >
                {wordDiffs.map((wordObj, wordIdx) => {
                  if (wordObj.type === 'same') {
                    // Same word - no highlighting
                    return <span key={wordIdx}>{wordObj.word}</span>;
                  } else if (wordObj.type === 'left-only') {
                    // Word exists in left but not in right - GREEN
                    return (
                      <span
                        key={wordIdx}
                        style={{
                          backgroundColor: '#c8e6c9',
                          fontWeight: 'bold',
                        }}
                      >
                        {wordObj.word}
                      </span>
                    );
                  } else {
                    // Word exists in right but not in left - RED
                    return (
                      <span
                        key={wordIdx}
                        style={{
                          backgroundColor: '#ffcdd2',
                          fontWeight: 'bold',
                        }}
                      >
                        {wordObj.word}
                      </span>
                    );
                  }
                })}
              </Box>
            );
          }
        })}
      </Box>
    );
  };

  return (
    <Box sx={{ mb: 2, border: '1px solid #ddd', borderRadius: 1, overflow: 'hidden' }}>
      {/* Header with collapse button */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          p: 1,
          backgroundColor: '#f5f5f5',
          borderBottom: '1px solid #ddd',
          cursor: 'pointer',
        }}
        onClick={() => setIsCollapsed(!isCollapsed)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <span style={{ fontSize: '16px' }}>{isCollapsed ? '▶' : '▼'}</span>
          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
            {block1 ? `${block1.type}: ${block1.name}` : ''}
            {block2 && !block1 ? `${block2.type}: ${block2.name}` : ''}
          </Typography>
        </Box>
        <Typography variant="caption" sx={{ color: '#666' }}>
          Similarity: {(similarity * 100).toFixed(1)}%
        </Typography>
      </Box>

      {/* Collapsible content */}
      {!isCollapsed && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 0,
            }}
          >
            <Box sx={{ borderRight: '1px solid #ddd' }}>
              <Box
                sx={{
                  backgroundColor: block1 ? '#e3f2fd' : '#ffebee',
                  p: 1,
                  fontWeight: 'bold',
                  fontSize: '12px',
                  borderBottom: '1px solid #ddd',
                }}
              >
                {block1 ? (
                  <>{block1.type}: {block1.name}</>
                ) : (
                  <Box sx={{ color: '#c62828' }}>❌ No Match Found</Box>
                )}
              </Box>
              <Box sx={{ p: 1, maxHeight: '350px', overflowY: 'auto', backgroundColor: block1 ? '#fafafa' : '#fff' }}>
                {block1 ? (
                  <RenderText 
                    text={block1.content} 
                    lineDiff={lineDiff1} 
                    isLeftSide={true} 
                  />
                ) : (
                  <Box sx={{ color: '#999', fontStyle: 'italic', fontSize: '12px', p: 2 }}>
                    No matching block in Record 1
                  </Box>
                )}
              </Box>
            </Box>

            <Box>
              <Box
                sx={{
                  backgroundColor: block2 ? '#e8f5e9' : '#ffebee',
                  p: 1,
                  fontWeight: 'bold',
                  fontSize: '12px',
                  borderBottom: '1px solid #ddd',
                }}
              >
                {block2 ? (
                  <>{block2.type}: {block2.name}</>
                ) : (
                  <Box sx={{ color: '#c62828' }}>❌ No Match Found</Box>
                )}
              </Box>
              <Box sx={{ p: 1, maxHeight: '350px', overflowY: 'auto', backgroundColor: block2 ? '#fafafa' : '#fff' }}>
                {block2 ? (
                  <RenderText 
                    text={block2.content} 
                    lineDiff={lineDiff1} 
                    isLeftSide={false} 
                  />
                ) : (
                  <Box sx={{ color: '#999', fontStyle: 'italic', fontSize: '12px', p: 2 }}>
                    No matching block in Record 2
                  </Box>
                )}
              </Box>
            </Box>
          </Box>

          {/* Summary bar */}
          <Box
            sx={{
              backgroundColor: '#f5f5f5',
              p: '8px 12px',
              fontSize: '11px',
              borderTop: '1px solid #ddd',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {(block1 && block2) ? (
              <>
                <Box sx={{ color: '#666' }}>
                  Similar: {sameCounts.samePercentage}% | Similarity Score: {(similarity * 100).toFixed(1)}%
                </Box>
                <Box sx={{ color: '#999', fontSize: '10px' }}>
                  L: {sameCounts.same1}/{sameCounts.total1} same | R: {sameCounts.same2}/{sameCounts.total2} same
                </Box>
              </>
            ) : block1 ? (
              <Box sx={{ color: '#c62828', fontWeight: 'bold' }}>
                ❌ Unmatched - Only in Record 1
              </Box>
            ) : (
              <Box sx={{ color: '#1b5e20', fontWeight: 'bold' }}>
                ✅ Unmatched - Only in Record 2
              </Box>
            )}
          </Box>
        </>
      )}
    </Box>
  );
};

const ConvertCodeAnalysis: React.FC<Props> = ({ open, onClose }) => {
  const dataProvider = useDataProvider();
  const [records, setRecords] = useState<ConvertCodeRecord[]>([]);
  const [record1, setRecord1] = useState<string>('');
  const [record2, setRecord2] = useState<string>('');
  const [showOnlyDifferences, setShowOnlyDifferences] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // Refs for synchronized scrolling in raw text mode
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      const loadRecords = async () => {
        try {
          setLoading(true);
          const response = await dataProvider.getList('ConvertCode', {
            pagination: { page: 1, perPage: 1000 },
            sort: { field: 'id', order: 'DESC' },
            filter: {},
          });
          setRecords(response.data || []);
        } catch (error) {
          console.error('Failed to load records:', error);
          setRecords([]);
        } finally {
          setLoading(false);
        }
      };
      loadRecords();
    }
  }, [open, dataProvider]);

  const selectedRecord1 = useMemo(
    () => records.find((r) => String(r.id) === record1),
    [records, record1]
  );

  const selectedRecord2 = useMemo(
    () => records.find((r) => String(r.id) === record2),
    [records, record2]
  );

  const blocks1 = useMemo(() => {
    const content = selectedRecord1?.gherkinCode || selectedRecord1?.convertedCode || '';
    return parseGherkinBlocks(content);
  }, [selectedRecord1]);

  const blocks2 = useMemo(() => {
    const content = selectedRecord2?.gherkinCode || selectedRecord2?.convertedCode || '';
    return parseGherkinBlocks(content);
  }, [selectedRecord2]);

  // Match blocks and identify differences
  const blockComparisons = useMemo(() => {
    const matches = findMatchingBlocksWithScores(blocks1, blocks2);
    const compared: Array<{
      block1?: GherkinBlock;
      block2?: GherkinBlock;
      similarity?: number;
      originalIndex?: number;
    }> = [];
    const usedBlocks2 = new Set<GherkinBlock>();

    // Process blocks in blocks1 order (not by similarity)
    for (let i = 0; i < blocks1.length; i++) {
      const block1 = blocks1[i];
      const match = matches.get(i);
      
      if (match) {
        // Matched pair
        compared.push({
          block1,
          block2: match.block,
          similarity: match.similarity,
          originalIndex: i,
        });
        usedBlocks2.add(match.block);
      } else {
        // Unmatched from blocks1
        compared.push({ block1, originalIndex: i });
      }
    }

    // Add remaining unmatched blocks from blocks2 at the end
    for (const block2 of blocks2) {
      if (!usedBlocks2.has(block2)) {
        compared.push({ block2 });
      }
    }

    return compared;
  }, [blocks1, blocks2]);

  // Handle synchronized scrolling in raw text mode
  const handleMouseWheelScroll = (e: React.WheelEvent) => {
    if (!showRawText || !containerRef.current) return;

    const container = containerRef.current;
    const rect = container.getBoundingClientRect();
    const contentAreaWidth = rect.width;
    const contentAreaLeft = rect.left;
    const mouseXRelative = e.clientX - contentAreaLeft;
    const middleMargin = 50; // 50px margin for middle zone detection

    // Detect if mouse is in the middle (between the two columns)
    const isInMiddle = mouseXRelative > contentAreaWidth / 2 - middleMargin && mouseXRelative < contentAreaWidth / 2 + middleMargin;

    e.preventDefault();

    if (isInMiddle) {
      // Scroll both sides
      if (leftScrollRef.current) {
        leftScrollRef.current.scrollTop += e.deltaY;
      }
      if (rightScrollRef.current) {
        rightScrollRef.current.scrollTop += e.deltaY;
      }
    } else if (mouseXRelative < contentAreaWidth / 2) {
      // Scroll only left side
      if (leftScrollRef.current) {
        leftScrollRef.current.scrollTop += e.deltaY;
        e.preventDefault();
      }
    } else {
      // Scroll only right side
      if (rightScrollRef.current) {
        rightScrollRef.current.scrollTop += e.deltaY;
        e.preventDefault();
      }
    }
  };

  const handleClose = () => {
    setRecord1('');
    setRecord2('');
    setShowOnlyDifferences(false);
    setShowRawText(false);
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xl" fullWidth>
      <DialogTitle>Convert Code Analysis - Smart Keyword-Based Comparison</DialogTitle>
      <DialogContent sx={{ pt: 2, maxHeight: '90vh', overflowY: 'auto' }}>
        <Box sx={{ display: 'flex', gap: 2, mb: 3, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <FormControl sx={{ minWidth: 280 }}>
            <InputLabel>Record 1</InputLabel>
            <Select
              value={record1}
              onChange={(e) => setRecord1(e.target.value)}
              label="Record 1"
              disabled={loading}
            >
              <MenuItem value="">-- Select Record --</MenuItem>
              {records.map((r) => (
                <MenuItem key={r.id} value={String(r.id)}>
                  ID: {r.id} - {r.prompt?.substring(0, 40) || 'N/A'}...
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl sx={{ minWidth: 280 }}>
            <InputLabel>Record 2</InputLabel>
            <Select
              value={record2}
              onChange={(e) => setRecord2(e.target.value)}
              label="Record 2"
              disabled={loading}
            >
              <MenuItem value="">-- Select Record --</MenuItem>
              {records.map((r) => (
                <MenuItem key={r.id} value={String(r.id)}>
                  ID: {r.id} - {r.prompt?.substring(0, 40) || 'N/A'}...
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControlLabel
            control={
              <Checkbox
                checked={showOnlyDifferences}
                onChange={(e) => setShowOnlyDifferences(e.target.checked)}
                disabled={!record1 || !record2 || showRawText}
              />
            }
            label="Show Only Differences"
          />

          <FormControlLabel
            control={
              <Checkbox
                checked={showRawText}
                onChange={(e) => setShowRawText(e.target.checked)}
                disabled={!record1 || !record2}
              />
            }
            label="Show Raw Text Only"
          />
        </Box>

        {record1 && record2 && (
          <Box>
            {/* Raw Text Display Mode */}
            {showRawText && (
              <Box>
                <Paper sx={{ p: 2, mb: 3, backgroundColor: '#fff3e0', border: '1px solid #ffb74d' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 2, color: '#e65100' }}>
                    📄 Raw Text Comparison (Original Content)
                  </Typography>
                  <Box 
                    ref={containerRef}
                    onWheel={handleMouseWheelScroll}
                    sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, cursor: 'grab' }}
                  >
                    {/* Record 1 Raw Text */}
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2', backgroundColor: '#e3f2fd', p: 1, borderRadius: 1 }}>
                        Record 1 (ID: {selectedRecord1?.id})
                      </Typography>
                      <Box 
                        ref={leftScrollRef}
                        sx={{
                        p: 2,
                        backgroundColor: '#fafafa',
                        borderRadius: 1,
                        border: '1px solid #ddd',
                        maxHeight: '500px',
                        overflowY: 'auto',
                        fontFamily: 'monospace',
                        fontSize: '12px',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word'
                      }}>
                        {selectedRecord1?.gherkinCode || selectedRecord1?.convertedCode || 'N/A'}
                      </Box>
                    </Box>

                    {/* Record 2 Raw Text */}
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2', backgroundColor: '#e8f5e9', p: 1, borderRadius: 1 }}>
                        Record 2 (ID: {selectedRecord2?.id})
                      </Typography>
                      <Box 
                        ref={rightScrollRef}
                        sx={{
                        p: 2,
                        backgroundColor: '#fafafa',
                        borderRadius: 1,
                        border: '1px solid #ddd',
                        maxHeight: '500px',
                        overflowY: 'auto',
                        fontFamily: 'monospace',
                        fontSize: '12px',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word'
                      }}>
                        {selectedRecord2?.gherkinCode || selectedRecord2?.convertedCode || 'N/A'}
                      </Box>
                    </Box>
                  </Box>
                </Paper>
              </Box>
            )}

            {/* Regular Matching Display Mode */}
            {!showRawText && (
              <>
            {/* Record Metadata Display */}
            <Paper sx={{ p: 2, mb: 3, backgroundColor: '#e3f2fd', border: '1px solid #90caf9' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 2, color: '#1565c0' }}>
                📋 Record Metadata
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
                    Record 1 (ID: {selectedRecord1?.id})
                  </Typography>
                  <Box sx={{ fontSize: '13px', mb: 1 }}>
                    <Box sx={{ color: '#666', fontWeight: 'bold' }}>AI Mode:</Box>
                    <Box sx={{ p: 1, backgroundColor: '#fff', borderRadius: 1, mt: 0.5 }}>
                      {selectedRecord1?.aiMode || 'N/A'}
                    </Box>
                  </Box>
                  <Box sx={{ fontSize: '13px' }}>
                    <Box sx={{ color: '#666', fontWeight: 'bold' }}>Prompt:</Box>
                    <Box sx={{ p: 1, backgroundColor: '#fff', borderRadius: 1, mt: 0.5, maxHeight: '80px', overflowY: 'auto' }}>
                      {selectedRecord1?.prompt || 'N/A'}
                    </Box>
                  </Box>
                </Box>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
                    Record 2 (ID: {selectedRecord2?.id})
                  </Typography>
                  <Box sx={{ fontSize: '13px', mb: 1 }}>
                    <Box sx={{ color: '#666', fontWeight: 'bold' }}>AI Mode:</Box>
                    <Box sx={{ p: 1, backgroundColor: '#fff', borderRadius: 1, mt: 0.5 }}>
                      {selectedRecord2?.aiMode || 'N/A'}
                    </Box>
                  </Box>
                  <Box sx={{ fontSize: '13px' }}>
                    <Box sx={{ color: '#666', fontWeight: 'bold' }}>Prompt:</Box>
                    <Box sx={{ p: 1, backgroundColor: '#fff', borderRadius: 1, mt: 0.5, maxHeight: '80px', overflowY: 'auto' }}>
                      {selectedRecord2?.prompt || 'N/A'}
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Paper>

            {blockComparisons.length === 0 ? (
              <Typography variant="body2" color="textSecondary">
                No blocks found in either record
              </Typography>
            ) : (
              <Box>
                {blockComparisons.map((comp, idx) => {
                  const hasBoth = comp.block1 && comp.block2;
                  const isDifferent =
                    hasBoth && comp.block1!.content !== comp.block2!.content;

                  // Filter for differences - only show if content is different
                  if (showOnlyDifferences && !isDifferent && hasBoth) {
                    return null;
                  }

                  // Filter unmatched blocks - don't show when filtering for differences
                  if (!hasBoth && showOnlyDifferences) {
                    return null;
                  }

                  return (
                    <Box key={idx}>
                      <SideBySideBlockComparison
                        block1={comp.block1}
                        block2={comp.block2}
                        similarity={comp.similarity}
                        showDifferences={showOnlyDifferences}
                      />
                    </Box>
                  );
                })}
              </Box>
            )}

            {/* Summary */}
            <Paper sx={{ p: 2, backgroundColor: '#f5f5f5', mt: 3 }}>
              <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>
                📊 Summary Statistics
              </Typography>
              <Box sx={{ fontSize: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 1 }}>
                <Box>
                  <Box sx={{ color: '#666' }}>Total Blocks (L):</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px' }}>{blocks1.length}</Box>
                </Box>
                <Box>
                  <Box sx={{ color: '#666' }}>Total Blocks (R):</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px' }}>{blocks2.length}</Box>
                </Box>
                <Box>
                  <Box sx={{ color: '#666' }}>Matched Pairs:</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px', color: '#1976d2' }}>
                    {blockComparisons.filter((c) => c.block1 && c.block2).length}
                  </Box>
                </Box>
                <Box>
                  <Box sx={{ color: '#666' }}>Content Different:</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px', color: '#d32f2f' }}>
                    {blockComparisons.filter((c) => c.block1 && c.block2 && c.block1.content !== c.block2.content).length}
                  </Box>
                </Box>
                <Box>
                  <Box sx={{ color: '#666' }}>Only in L:</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px' }}>
                    {blockComparisons.filter((c) => c.block1 && !c.block2).length}
                  </Box>
                </Box>
                <Box>
                  <Box sx={{ color: '#666' }}>Only in R:</Box>
                  <Box sx={{ fontWeight: 'bold', fontSize: '14px' }}>
                    {blockComparisons.filter((c) => !c.block1 && c.block2).length}
                  </Box>
                </Box>
              </Box>
            </Paper>
              </>
            )}
          </Box>
        )}

        {!record1 && !record2 && !loading && (
          <Typography variant="body2" color="textSecondary">
            Please select two records to compare
          </Typography>
        )}

        {loading && (
          <Typography variant="body2" color="textSecondary">
            Loading records...
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default ConvertCodeAnalysis;
