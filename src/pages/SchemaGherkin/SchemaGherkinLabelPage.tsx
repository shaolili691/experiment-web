import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import RefreshIcon from '@mui/icons-material/Refresh';
import LinkIcon from '@mui/icons-material/Link';
import { useNotify } from 'react-admin';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import specificationService, { ZNotationCode } from '../../services/specificationService.ts';
import { schemaService, Schema } from '../../services/schemaService.ts';
import { gherkinService, Gherkin } from '../../services/gherkinService.ts';
import schemaGherkinService, { SchemaGherkin } from '../../services/schemaGherkinService.ts';
import convertCodeService, { ConvertCodeRecord } from '../../services/convertCodeService.ts';
import SchemaGherkinExportDialog from './SchemaGherkinExportDialog.tsx';

interface MappingPair {
  id?: string | number;
  schemaId: string | number;
  gherkinId: string | number;
  displayOrder: number;
}

// Grouped display for 1:N and N:1 relationships
interface GroupedMappingDisplay {
  displayOrder: number;
  schemaIds: (string | number)[];
  gherkinIds: (string | number)[];
  pairs: MappingPair[]; // Original pairs for processing
  relationType: RelationType;
}

interface DragState {
  draggedIndex: number | null;
  dragOverIndex: number | null;
}

// 配对关系类型
enum RelationType {
  ONE_TO_ONE = '1:1',
  ONE_TO_MANY = '1:N',
  MANY_TO_ONE = 'N:1',
  MANY_TO_MANY = 'M:N',
}

const normalizeId = (id: string | number | undefined | null): string | null => {
  if (id === undefined || id === null) {
    return null;
  }
  return String(id);
};

const getMappingsSignature = (items: MappingPair[]) =>
  items
    .map((item) => {
      const schemaId = normalizeId(item.schemaId) || '';
      const gherkinId = normalizeId(item.gherkinId) || '';
      return `${item.displayOrder}:${schemaId}:${gherkinId}:${item.id ?? ''}`;
    })
    .join('|');

const SchemaGherkinLabelPage: React.FC = () => {
  const notify = useNotify();
  
  // State for specifications
  const [specifications, setSpecifications] = useState<ZNotationCode[]>([]);
  const [selectedSpecification, setSelectedSpecification] = useState<ZNotationCode | null>(null);
  const [loadingSpecifications, setLoadingSpecifications] = useState(false);
  
  // State for schemas and gherkins
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [convertCodes, setConvertCodes] = useState<ConvertCodeRecord[]>([]);
  const [filteredGherkins, setFilteredGherkins] = useState<Gherkin[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  
  // State for drag and drop
  const [dragState, setDragState] = useState<DragState>({
    draggedIndex: null,
    dragOverIndex: null,
  });
  
  // State for mappings
  const [mappings, setMappings] = useState<MappingPair[]>([]);
  const [selectedSchema, setSelectedSchema] = useState<Schema | null>(null);
  const [selectedConvertCode, setSelectedConvertCode] = useState<ConvertCodeRecord | null>(null);

  // State for multi-select in Create New Mappings
  const [selectedSchemaIds, setSelectedSchemaIds] = useState<Set<string | number>>(new Set());
  const [selectedGherkinIds, setSelectedGherkinIds] = useState<Set<string | number>>(new Set());

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [baselineMappingsSignature, setBaselineMappingsSignature] = useState('');

  const currentMappingsSignature = useMemo(() => getMappingsSignature(mappings), [mappings]);
  const hasUnsavedChanges = currentMappingsSignature !== baselineMappingsSignature;
  const shouldBlockNavigation = hasUnsavedChanges && !saving;
  const blocker = useBlocker(shouldBlockNavigation);

  useBeforeUnload(
    React.useCallback(
      (event) => {
        if (!shouldBlockNavigation) {
          return;
        }

        event.preventDefault();
        event.returnValue = '';
      },
      [shouldBlockNavigation]
    )
  );

  useEffect(() => {
    if (blocker.state === 'blocked') {
      setPendingLeaveAction(() => () => blocker.proceed());
      setLeaveConfirmOpen(true);
    }
  }, [blocker]);

  const commitLoadedMappings = (items: MappingPair[]) => {
    setMappings(items);
    setBaselineMappingsSignature(getMappingsSignature(items));
  };

  const confirmDiscardChanges = (action: () => void) => {
    if (!shouldBlockNavigation) {
      action();
      return;
    }

    setPendingLeaveAction(() => action);
    setLeaveConfirmOpen(true);
  };

  const handleConfirmLeave = () => {
    setLeaveConfirmOpen(false);
    const action = pendingLeaveAction;
    setPendingLeaveAction(null);
    action?.();
  };

  const handleCancelLeave = () => {
    setLeaveConfirmOpen(false);
    setPendingLeaveAction(null);

    if (blocker.state === 'blocked') {
      blocker.reset();
    }
  };

  // Load all specifications on mount
  useEffect(() => {
    loadSpecifications();
  }, []);

  // Load schemas and gherkins when specification is selected
  useEffect(() => {
    if (selectedSpecification?.id) {
      loadSchemaAndGherkins(selectedSpecification.id);
    } else {
      setSchemas([]);
      setConvertCodes([]);
      setFilteredGherkins([]);
      commitLoadedMappings([]);
      setSelectedSchema(null);
      setSelectedConvertCode(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSpecification]);

  useEffect(() => {
    if (!selectedConvertCode?.id) {
      setFilteredGherkins([]);
      commitLoadedMappings([]);
      return;
    }

    if (!selectedSpecification?.id) {
      return;
    }

    // When convertCode changes, reload both scenarios and mappings
    loadDataForConvertCode(selectedConvertCode.id, selectedSpecification.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConvertCode]);

  const loadSpecifications = async () => {
    setLoadingSpecifications(true);
    setError('');

    try {
      const response = await specificationService.getSpecifications();
      if (response.success && response.data) {
        const data = Array.isArray(response.data) ? response.data : [response.data];
        setSpecifications(data);
      } else {
        setSpecifications([]);
        setError(response.error || 'Failed to load specifications');
      }
    } catch (err) {
      console.error('Load specifications error:', err);
      setSpecifications([]);
      setError('Failed to load specifications');
    } finally {
      setLoadingSpecifications(false);
    }
  };

  const loadSchemaAndGherkins = async (specificationId: string | number, preserveSelection: boolean = false) => {
    setLoadingData(true);
    setError('');

    // Save current selection state if preserving
    const savedSchema = preserveSelection ? selectedSchema : null;
    const savedConvertCode = preserveSelection ? selectedConvertCode : null;

    console.log('🔄 Loading data for specification:', specificationId, 'preserveSelection:', preserveSelection);

    try {
      // Load schemas and convert codes first
      const [schemaResponse, convertCodeResponse] = await Promise.all([
        schemaService.getSchemasBySpecificationId(specificationId),
        convertCodeService.getRecordsBySpecificationId(specificationId),
      ]);

      console.log('📦 API Responses:', {
        schemas: schemaResponse.success ? (Array.isArray(schemaResponse.data) ? schemaResponse.data.length : 1) : 'failed',
        convertCodes: convertCodeResponse.success ? convertCodeResponse.data?.length : 'failed',
      });

      // Process schemas first
      if (schemaResponse.success && schemaResponse.data) {
        const schemaData = Array.isArray(schemaResponse.data) ? schemaResponse.data : [schemaResponse.data];
        setSchemas(schemaData);
      } else {
        setSchemas([]);
        setError(schemaResponse.error || 'Failed to load schemas');
      }

      if (convertCodeResponse.success && convertCodeResponse.data) {
        setConvertCodes(convertCodeResponse.data);
      } else {
        setConvertCodes([]);
      }
      
      // When preserving selection (after save), load mappings immediately
      // Otherwise, wait for convertCode selection to load mappings
      if (preserveSelection && savedConvertCode?.id) {
        // Will be loaded by loadDataForConvertCode below
      } else {
        // Clear mappings, wait for convertCode selection
        commitLoadedMappings([]);
      }

      // Restore or clear selection state
      if (preserveSelection) {
        setSelectedSchema(savedSchema);
        setSelectedConvertCode(savedConvertCode);
        // Reload data for convertCode if it was selected
        if (savedConvertCode?.id) {
          console.log('🔄 Reloading data for convertCode:', savedConvertCode.id);
          await loadDataForConvertCode(savedConvertCode.id, specificationId);
        }
      } else {
        setSelectedSchema(null);
        
        // Auto-select first convert code if available
        if (convertCodeResponse.success && convertCodeResponse.data && convertCodeResponse.data.length > 0) {
          const firstConvertCode = convertCodeResponse.data[0];
          console.log('🎯 Auto-selecting first convert code:', firstConvertCode.id);
          setSelectedConvertCode(firstConvertCode);
          // This will trigger the useEffect to load data for this convertCode
        } else {
          setSelectedConvertCode(null);
          setFilteredGherkins([]);
        }
      }
    } catch (err) {
      console.error('❌ Load data error:', err);
      setError('Failed to load data');
    } finally {
      setLoadingData(false);
    }
  };


  // Multi-select handlers for batch mapping
  const toggleSchemaSelection = (schemaId: string | number) => {
    setSelectedSchemaIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(schemaId)) {
        newSet.delete(schemaId);
      } else {
        newSet.add(schemaId);
      }
      return newSet;
    });
  };

  const toggleGherkinSelection = (gherkinId: string | number) => {
    setSelectedGherkinIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(gherkinId)) {
        newSet.delete(gherkinId);
      } else {
        newSet.add(gherkinId);
      }
      return newSet;
    });
  };

  const handleBatchMatch = () => {
    if (selectedSchemaIds.size === 0 || selectedGherkinIds.size === 0) {
      notify('Please select at least one schema and one gherkin scenario', { type: 'warning' });
      return;
    }

    const newMappings: MappingPair[] = [];
    const existingPairs = new Set(
      mappings
        .map((m) => {
          const schemaId = normalizeId(m.schemaId);
          const gherkinId = normalizeId(m.gherkinId);
          return schemaId && gherkinId ? `${schemaId}-${gherkinId}` : null;
        })
        .filter((key): key is string => key !== null)
    );
    
    // Create mapping for each schema-gherkin combination
    selectedSchemaIds.forEach(schemaId => {
      selectedGherkinIds.forEach(gherkinId => {
        const normalizedSchemaId = normalizeId(schemaId);
        const normalizedGherkinId = normalizeId(gherkinId);
        if (normalizedSchemaId === null || normalizedGherkinId === null) {
          return;
        }

        const pairKey = `${normalizedSchemaId}-${normalizedGherkinId}`;
        
        // Avoid duplicate mappings
        if (!existingPairs.has(pairKey)) {
          newMappings.push({
            schemaId,
            gherkinId,
            displayOrder: mappings.length + newMappings.length,
          });
        }
      });
    });

    if (newMappings.length === 0) {
      notify('All selected combinations are already mapped', { type: 'info' });
      return;
    }

    // Add new mappings to existing ones
    setMappings([...mappings, ...newMappings]);
    
    // Clear selections
    setSelectedSchemaIds(new Set());
    setSelectedGherkinIds(new Set());
    
    notify(`Created ${newMappings.length} new mapping(s). Click Save to persist changes.`, { type: 'success' });
  };

  const handleSelectAllSchemas = () => {
    const unmappedSchemaIds = schemas
      .filter(s => !mappings.some(m => m.schemaId === s.id))
      .map(s => s.id)
      .filter((id): id is string | number => id !== undefined);
    
    setSelectedSchemaIds(new Set(unmappedSchemaIds));
  };

  const handleSelectAllGherkins = () => {
    const unmappedGherkinIds = filteredGherkins
      .filter(g => !mappings.some(m => m.gherkinId === g.id))
      .map(g => g.id)
      .filter((id): id is string | number => id !== undefined);
    
    setSelectedGherkinIds(new Set(unmappedGherkinIds));
  };

  const handleClearSchemaSelection = () => {
    setSelectedSchemaIds(new Set());
  };

  const handleClearGherkinSelection = () => {
    setSelectedGherkinIds(new Set());
  };

  const loadDataForConvertCode = async (convertCodeId: string | number, specificationId: string | number) => {
    setLoadingData(true);
    setError('');

    console.log('🔄 Loading data for convertCode:', convertCodeId, 'specification:', specificationId);

    try {
      // Load schemas (restore specification data), scenarios, and mappings in parallel
      const [schemaResponse, gherkinResponse, mappingResponse] = await Promise.all([
        schemaService.getSchemasBySpecificationId(specificationId),
        gherkinService.getGherkinsByConvertCodeId(convertCodeId),
        schemaGherkinService.getSchemaGherkinsBySpecificationAndConvertCodeId(specificationId, convertCodeId),
      ]);

      console.log('📦 ConvertCode data responses:', {
        schemas: schemaResponse.success ? (Array.isArray(schemaResponse.data) ? schemaResponse.data.length : 1) : 'failed',
        gherkins: gherkinResponse.success ? (Array.isArray(gherkinResponse.data) ? gherkinResponse.data.length : 1) : 'failed',
        mappings: mappingResponse.success ? (Array.isArray(mappingResponse.data) ? mappingResponse.data.length : 1) : 'failed',
      });

      // Update schemas (restore specification data)
      let loadedSchemas: Schema[] = [];
      if (schemaResponse.success && schemaResponse.data) {
        const schemaData = Array.isArray(schemaResponse.data) ? schemaResponse.data : [schemaResponse.data];
        loadedSchemas = schemaData;
        setSchemas(schemaData);
        console.log('✅ Schemas restored:', schemaData.length, 'items');
      } else {
        setSchemas([]);
        console.log('⚠️ No schemas data');
      }

      // Update gherkins
      if (gherkinResponse.success && gherkinResponse.data) {
        const gherkinData = Array.isArray(gherkinResponse.data) ? gherkinResponse.data : [gherkinResponse.data];
        setFilteredGherkins(gherkinData);
        console.log('✅ Gherkins loaded:', gherkinData.length, 'items');
      } else {
        setFilteredGherkins([]);
        console.log('⚠️ No gherkins data');
      }

      // Update mappings
      let pairs: MappingPair[] = [];
      if (mappingResponse.success && mappingResponse.data) {
        const mappingData = Array.isArray(mappingResponse.data) ? mappingResponse.data : [mappingResponse.data];
        console.log('📋 Raw mapping data for convertCode:', mappingData);

        // Filter by schema IDs to ensure mappings belong to current specification
        const schemaIds = new Set(
          loadedSchemas.map((s) => normalizeId(s.id)).filter((id): id is string => id !== null)
        );

        pairs = mappingData
          .filter((m: any) => {
            const schemaId = normalizeId(m.schemaId);
            const gherkinId = normalizeId(m.gherkinId);
            return schemaId !== null && gherkinId !== null && schemaIds.has(schemaId);
          })
          .map((m: any) => ({
            id: m.id,
            schemaId: m.schemaId!,
            gherkinId: m.gherkinId!,
            displayOrder: m.displayOrder ?? 999999,
          }))
          .sort((a: MappingPair, b: MappingPair) => a.displayOrder - b.displayOrder);

        console.log('✅ Processed mappings for convertCode:', pairs.length, 'pairs');
        commitLoadedMappings(pairs);
      } else {
        console.log('⚠️ No mappings found for convertCode - initial state');
        commitLoadedMappings([]);
      }

      // Clear selection state
      setSelectedSchema(null);
      setSelectedSchemaIds(new Set());
      setSelectedGherkinIds(new Set());

    } catch (err) {
      console.error('❌ Load data for convertCode error:', err);
      setError('Failed to load data for convert code');
      setFilteredGherkins([]);
      setMappings([]);
    } finally {
      setLoadingData(false);
    }
  };

  const visibleSchemaIds = useMemo(
    () => new Set(schemas.map((item) => normalizeId(item.id)).filter((id): id is string => id !== null)),
    [schemas]
  );

  const visibleGherkinIds = useMemo(
    () => new Set(filteredGherkins.map((item) => normalizeId(item.id)).filter((id): id is string => id !== null)),
    [filteredGherkins]
  );

  const schemaByIdMap = useMemo(() => {
    const map = new Map<string, Schema>();
    schemas.forEach((schema) => {
      const id = normalizeId(schema.id);
      if (id !== null) {
        map.set(id, schema);
      }
    });
    return map;
  }, [schemas]);

  const gherkinByIdMap = useMemo(() => {
    const map = new Map<string, Gherkin>();
    filteredGherkins.forEach((gherkin) => {
      const id = normalizeId(gherkin.id);
      if (id !== null) {
        map.set(id, gherkin);
      }
    });
    return map;
  }, [filteredGherkins]);

  // Filter mappings to show only those with both sides visible
  const visiblePairs = useMemo(
    () => {
      const pairByKey = new Map<string, MappingPair>();

      mappings.forEach((m) => {
        const schemaId = normalizeId(m.schemaId);
        const gherkinId = normalizeId(m.gherkinId);
        if (schemaId === null || gherkinId === null) {
          return;
        }
        if (!visibleSchemaIds.has(schemaId) || !visibleGherkinIds.has(gherkinId)) {
          return;
        }

        const key = `${schemaId}-${gherkinId}`;
        const existing = pairByKey.get(key);
        const normalizedPair: MappingPair = {
          ...m,
          schemaId,
          gherkinId,
        };

        if (!existing || normalizedPair.displayOrder < existing.displayOrder) {
          pairByKey.set(key, normalizedPair);
        }
      });

      const filtered = Array.from(pairByKey.values()).sort((a, b) => a.displayOrder - b.displayOrder);
      console.log('👁️ Visible pairs calculation:', {
        totalMappings: mappings.length,
        visibleSchemas: visibleSchemaIds.size,
        visibleGherkins: visibleGherkinIds.size,
        visiblePairs: filtered.length
      });
      return filtered;
    },
    [mappings, visibleSchemaIds, visibleGherkinIds]
  );

  // Get relation type badge for display
  const getRelationBadge = (relationType: RelationType) => {
    const colors: Record<RelationType, { bg: string; text: string }> = {
      [RelationType.ONE_TO_ONE]: { bg: '#e3f2fd', text: '#1976d2' },
      [RelationType.ONE_TO_MANY]: { bg: '#f3e5f5', text: '#7b1fa2' },
      [RelationType.MANY_TO_ONE]: { bg: '#fff3e0', text: '#e65100' },
      [RelationType.MANY_TO_MANY]: { bg: '#e8f5e9', text: '#2e7d32' },
    };
    
    const color = colors[relationType];
    return { backgroundColor: color.bg, color: color.text };
  };

  // Group mappings by connected component and derive relation type from set cardinality.
  const groupedMappingDisplay = useMemo(() => {
    const grouped: GroupedMappingDisplay[] = [];
    const processedPairs = new Set<string>();

    visiblePairs.forEach(pair => {
      const pairKey = `${pair.schemaId}-${pair.gherkinId}`;
      if (processedPairs.has(pairKey)) return;

      const componentSchemaIds = new Set<string | number>();
      const componentGherkinIds = new Set<string | number>();
      const schemaQueue: (string | number)[] = [pair.schemaId];
      const gherkinQueue: (string | number)[] = [pair.gherkinId];

      while (schemaQueue.length > 0 || gherkinQueue.length > 0) {
        const nextSchemaId = schemaQueue.pop();
        if (nextSchemaId !== undefined && !componentSchemaIds.has(nextSchemaId)) {
          componentSchemaIds.add(nextSchemaId);
          visiblePairs
            .filter((p) => p.schemaId === nextSchemaId)
            .forEach((p) => {
              if (!componentGherkinIds.has(p.gherkinId)) {
                gherkinQueue.push(p.gherkinId);
              }
            });
        }

        const nextGherkinId = gherkinQueue.pop();
        if (nextGherkinId !== undefined && !componentGherkinIds.has(nextGherkinId)) {
          componentGherkinIds.add(nextGherkinId);
          visiblePairs
            .filter((p) => p.gherkinId === nextGherkinId)
            .forEach((p) => {
              if (!componentSchemaIds.has(p.schemaId)) {
                schemaQueue.push(p.schemaId);
              }
            });
        }
      }

      const schemaIds = [...componentSchemaIds];
      const gherkinIds = [...componentGherkinIds];
      const groupPairs = visiblePairs.filter(
        (p) => componentSchemaIds.has(p.schemaId) && componentGherkinIds.has(p.gherkinId)
      );
      groupPairs.forEach((p) => processedPairs.add(`${p.schemaId}-${p.gherkinId}`));

      let groupRelationType = RelationType.ONE_TO_ONE;
      if (schemaIds.length > 1 && gherkinIds.length > 1) {
        groupRelationType = RelationType.MANY_TO_MANY;
      } else if (schemaIds.length === 1 && gherkinIds.length > 1) {
        groupRelationType = RelationType.ONE_TO_MANY;
      } else if (schemaIds.length > 1 && gherkinIds.length === 1) {
        groupRelationType = RelationType.MANY_TO_ONE;
      }

      // Use the first pair's displayOrder as the group's displayOrder
      const minDisplayOrder = Math.min(...groupPairs.map(p => p.displayOrder));

      grouped.push({
        displayOrder: minDisplayOrder,
        schemaIds,
        gherkinIds,
        pairs: groupPairs,
        relationType: groupRelationType,
      });
    });

    // Sort by displayOrder
    return grouped.sort((a, b) => a.displayOrder - b.displayOrder);
  }, [visiblePairs]);

  const relationGroupCounts = useMemo(() => {
    return {
      oneToOne: groupedMappingDisplay.filter((g) => g.relationType === RelationType.ONE_TO_ONE).length,
      oneToMany: groupedMappingDisplay.filter((g) => g.relationType === RelationType.ONE_TO_MANY).length,
      manyToOne: groupedMappingDisplay.filter((g) => g.relationType === RelationType.MANY_TO_ONE).length,
      manyToMany: groupedMappingDisplay.filter((g) => g.relationType === RelationType.MANY_TO_MANY).length,
    };
  }, [groupedMappingDisplay]);

  // Calculate total grouped count from all mappings (for statistics)
  const totalGroupedCount = useMemo(() => {
    return groupedMappingDisplay.length;
  }, [groupedMappingDisplay]);

  const handleSave = async () => {
    if (!selectedSpecification?.id) {
      notify('Please select a specification', { type: 'warning' });
      return;
    }

    if (!selectedConvertCode?.id) {
      notify('Please select a convert code', { type: 'warning' });
      return;
    }

    setSaving(true);
    setError('');

    try {
      const currentTime = new Date().toISOString();
      const currentUser = localStorage.getItem('username') || 'System';

      // Create schema map for quick lookup
      const schemaMap = new Map(schemas.map((s) => [s.id, s]));
      
      // Check if mappings is empty - clear all mappings instead of saving empty array
      if (mappings.length === 0) {
        console.log('🗑️ Clearing all mappings for specification:', selectedSpecification.id, 'convertCode:', selectedConvertCode.id);
        const clearResponse = await schemaGherkinService.clearMappingsBySpecificationAndConvertCode(
          selectedSpecification.id,
          selectedConvertCode.id
        );

        if (clearResponse.success) {
          setBaselineMappingsSignature(getMappingsSignature([]));
          notify('All schema-gherkin mappings cleared successfully', { type: 'success' });
          // Reload data while preserving current selection
          await loadSchemaAndGherkins(selectedSpecification.id, true);
        } else {
          setError(clearResponse.error || 'Failed to clear mappings');
          notify(clearResponse.error || 'Failed to clear mappings', { type: 'error' });
        }
      } else {
        // Save mappings with displayOrder, specificationId, and convertedcodesId
        const schemaGherkins: SchemaGherkin[] = mappings.map((m, index) => {
          const schema = schemaMap.get(m.schemaId);
          const description = `Map ${schema?.name || 'Schema'} to Scenario`;

          return {
            id: m.id,
            schemaId: m.schemaId,
            gherkinId: m.gherkinId,
            description,
            matchedAt: currentTime,
            matchedBy: currentUser,
            displayOrder: index, // Save current order
            specificationId: selectedSpecification.id,
            convertedcodesId: selectedConvertCode.id,
          };
        });

        console.log('💾 Saving mappings with order, specificationId, convertedcodesId:', schemaGherkins.length, 'pairs');
        const response = await schemaGherkinService.batchSaveSchemaGherkins(schemaGherkins);
        
        if (response.success) {
          setBaselineMappingsSignature(getMappingsSignature(schemaGherkins.map((item, index) => ({
            id: item.id,
            schemaId: item.schemaId!,
            gherkinId: item.gherkinId!,
            displayOrder: index,
          }))));
          notify('Schema-Gherkin mappings saved successfully', { type: 'success' });
          // Reload data while preserving current selection
          await loadSchemaAndGherkins(selectedSpecification.id, true);
        } else {
          setError(response.error || 'Failed to save mappings');
          notify(response.error || 'Failed to save mappings', { type: 'error' });
        }
      }
    } catch (err) {
      console.error('❌ Save mappings error:', err);
      const errorMsg = 'Failed to save mappings';
      setError(errorMsg);
      notify(errorMsg, { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = () => {
    const specificationId = selectedSpecification?.id;
    if (specificationId) {
      confirmDiscardChanges(() => loadSchemaAndGherkins(specificationId));
    }
  };

  const handleOpenExportDialog = () => {
    if (!selectedSpecification?.id) {
      notify('Please select a specification first', { type: 'warning' });
      return;
    }

    setExportDialogOpen(true);
  };

  const handleSpecificationChange = (_: unknown, newValue: ZNotationCode | null) => {
    confirmDiscardChanges(() => setSelectedSpecification(newValue));
  };

  const handleConvertCodeChange = (_: unknown, newValue: ConvertCodeRecord | null) => {
    confirmDiscardChanges(() => setSelectedConvertCode(newValue));
  };

  // Row-level drag and drop handlers for matched pairs
  const handlePairDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.stopPropagation();
    setDragState({
      draggedIndex: index,
      dragOverIndex: null,
    });
    e.dataTransfer.effectAllowed = 'move';
  };

  const handlePairDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragState.draggedIndex !== null && dragState.draggedIndex !== index) {
      setDragState((prev) => ({
        ...prev,
        dragOverIndex: index,
      }));
    }
    e.dataTransfer.dropEffect = 'move';
  };

  const handlePairDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (dragState.draggedIndex !== null && dragState.draggedIndex !== targetIndex) {
      const updatedMappings = [...mappings];
      const [draggedItem] = updatedMappings.splice(dragState.draggedIndex, 1);
      updatedMappings.splice(targetIndex, 0, draggedItem);
      
      // Update displayOrder for all items
      const reorderedMappings = updatedMappings.map((m, idx) => ({
        ...m,
        displayOrder: idx,
      }));
      
      setMappings(reorderedMappings);
      notify('Pair order updated. Click Save to persist changes.', { type: 'info' });
    }
    
    setDragState({
      draggedIndex: null,
      dragOverIndex: null,
    });
  };

  const handlePairDragEnd = () => {
    setDragState({
      draggedIndex: null,
      dragOverIndex: null,
    });
  };

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Paper elevation={3} sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>
          Schema-Gherkin Label Management
        </Typography>
        
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Match schemas with gherkin scenarios. Drag matched rows to reorder. All changes are saved to database.
        </Typography>

        <Divider sx={{ my: 3 }} />

        {error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {/* Query Conditions */}
        <Box sx={{ mb: 2, display: 'flex', gap: 2, flexDirection: { xs: 'column', md: 'row' } }}>
          <Autocomplete
            size="small"
            sx={{ flex: 1 }}
            options={specifications}
            getOptionLabel={(option) => option.name || ''}
            value={selectedSpecification}
            onChange={handleSpecificationChange}
            loading={loadingSpecifications}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Specification Name"
                placeholder="Search specification name..."
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingSpecifications ? <CircularProgress size={20} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />

          <Autocomplete
            size="small"
            sx={{ flex: 1 }}
            options={convertCodes}
            getOptionLabel={(option) => {
              const id = option.id ?? '-';
              const aiMode = option.aiMode || 'N/A';
              return `#${id} | ${aiMode}`;
            }}
            value={selectedConvertCode}
            onChange={handleConvertCodeChange}
            disabled={!selectedSpecification || loadingData}
            renderInput={(params) => (
              <TextField
                {...params}
                label="ConvertCode (Filtered By SpecificationId)"
                placeholder={selectedSpecification ? 'Select convert code...' : 'Select specification first'}
              />
            )}
          />
        </Box>

        {selectedSpecification && (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Matching Overview
              </Typography>
              <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 2 }}>
                <Typography variant="body2">Total Schemas: {schemas.length}</Typography>
                <Typography variant="body2">Total Scenarios (filtered): {filteredGherkins.length}</Typography>
                <Typography variant="body2">Total Matched Pairs: {totalGroupedCount}</Typography>
                <Typography variant="body2">Visible Pairs: {groupedMappingDisplay.length}</Typography>
                <Typography variant="body2">Unmapped Schemas: {schemas.filter(s => !mappings.some(m => m.schemaId === s.id)).length}</Typography>
                <Typography variant="body2">Unmapped Scenarios: {filteredGherkins.filter(g => !mappings.some(m => m.gherkinId === g.id)).length}</Typography>
              </Box>

              {/* Relation Types + Legend combined in one row */}
              <Divider sx={{ my: 1.5 }} />
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'text.secondary', mr: 0.5 }}>
                  💡 Relation Types:
                </Typography>

                {/* 1:1 */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid', ...getRelationBadge(RelationType.ONE_TO_ONE), borderColor: getRelationBadge(RelationType.ONE_TO_ONE).color }}>
                  <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                    1:1 &nbsp;·&nbsp; {relationGroupCounts.oneToOne}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>One Schema → one Scenario</Typography>
                </Box>

                {/* 1:N */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid', ...getRelationBadge(RelationType.ONE_TO_MANY), borderColor: getRelationBadge(RelationType.ONE_TO_MANY).color }}>
                  <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                    1:N &nbsp;·&nbsp; {relationGroupCounts.oneToMany}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>One Schema → multiple Scenarios</Typography>
                </Box>

                {/* N:1 */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid', ...getRelationBadge(RelationType.MANY_TO_ONE), borderColor: getRelationBadge(RelationType.MANY_TO_ONE).color }}>
                  <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                    N:1 &nbsp;·&nbsp; {relationGroupCounts.manyToOne}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>Multiple Schemas → one Scenario</Typography>
                </Box>

                {/* M:N */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid', ...getRelationBadge(RelationType.MANY_TO_MANY), borderColor: getRelationBadge(RelationType.MANY_TO_MANY).color }}>
                  <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                    M:N &nbsp;·&nbsp; {relationGroupCounts.manyToMany}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>Multiple Schemas ↔ multiple Scenarios</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        )}

        {/* Action Buttons */}
        {selectedSpecification && (
          <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<SaveIcon />}
              onClick={handleSave}
              disabled={saving || loadingData}
            >
              {saving ? 'Saving...' : 'Save Mappings'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={handleRefresh}
              disabled={loadingData}
            >
              Refresh
            </Button>
            <Button
              variant="outlined"
              onClick={handleOpenExportDialog}
              disabled={loadingData}
            >
              Export
            </Button>
          </Box>
        )}

        {/* Matched Pairs Display */}
        {selectedSpecification && (
          <>
            {loadingData ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            ) : (
              <Box>
                {/* Matched Pairs Section */}
                <Card sx={{ mb: 3 }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Matched Pairs (Drag to Reorder)
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      Drag rows to reorder. Changes will be saved to database when you click Save.
                    </Typography>

                    {visiblePairs.length === 0 ? (
                      <Typography color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
                        No matched pairs yet. Select items below to create mappings.
                      </Typography>
                    ) : (
                      <List sx={{ mt: 2 }}>
                        {groupedMappingDisplay.map((groupDisplay, displayIndex) => {
                          const relationType = groupDisplay.relationType;
                          const isOneToMany = relationType === RelationType.ONE_TO_MANY;
                          const isManyToOne = relationType === RelationType.MANY_TO_ONE;
                          const isManyToMany = relationType === RelationType.MANY_TO_MANY;
                          const showMultipleSchemas = isManyToOne || isManyToMany;
                          const showMultipleGherkins = isOneToMany || isManyToMany;

                          // Get objects for left side (schemas)
                          const leftSchemas = groupDisplay.schemaIds
                            .map((id) => schemaByIdMap.get(String(id)))
                            .filter((item): item is Schema => !!item);
                          
                          // Get objects for right side (gherkins)
                          const rightGherkins = groupDisplay.gherkinIds
                            .map((id) => gherkinByIdMap.get(String(id)))
                            .filter((item): item is Gherkin => !!item);

                          return (
                            <ListItem
                              key={`group-${groupDisplay.displayOrder}-${displayIndex}`}
                              draggable
                              onDragStart={(e) => handlePairDragStart(e as any, displayIndex)}
                              onDragOver={(e) => handlePairDragOver(e as any, displayIndex)}
                              onDrop={(e) => handlePairDrop(e as any, displayIndex)}
                              onDragEnd={handlePairDragEnd}
                              sx={{
                                mb: 1,
                                border: '2px solid',
                                borderColor: 
                                  dragState.dragOverIndex === displayIndex ? 'primary.main' : 'divider',
                                borderRadius: 2,
                                bgcolor:
                                  dragState.draggedIndex === displayIndex ? 'action.hover' :
                                  dragState.dragOverIndex === displayIndex ? 'action.focus' :
                                  'background.paper',
                                cursor: 'move',
                                transition: 'all 0.2s ease',
                                opacity: dragState.draggedIndex === displayIndex ? 0.7 : 1,
                                '&:hover': {
                                  bgcolor: 'action.hover',
                                  borderColor: 'primary.light',
                                },
                              }}
                            >
                              <Box sx={{ display: 'flex', flex: 1, gap: 2, alignItems: 'flex-start', p: 1 }}>
                                {/* Order Number */}
                                <Box
                                  sx={{
                                    minWidth: 40,
                                    height: 40,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    bgcolor: 'primary.main',
                                    color: 'white',
                                    borderRadius: 1,
                                    fontWeight: 'bold',
                                    flexShrink: 0,
                                  }}
                                >
                                  {displayIndex + 1}
                                </Box>

                                {/* Schema (Left) - Single for 1:N, Multiple for N:1 and M:N */}
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                                      Schema{showMultipleSchemas ? 's' : ''}
                                    </Typography>
                                    {isOneToMany && (
                                      <Box sx={{ px: 1, py: 0.25, borderRadius: 1, fontSize: '0.7rem', fontWeight: 'bold', ...getRelationBadge(RelationType.ONE_TO_MANY) }}>
                                        1:N ({groupDisplay.gherkinIds.length})
                                      </Box>
                                    )}
                                    {isManyToMany && (
                                      <Box sx={{ px: 1, py: 0.25, borderRadius: 1, fontSize: '0.7rem', fontWeight: 'bold', ...getRelationBadge(RelationType.MANY_TO_MANY) }}>
                                        M:N ({groupDisplay.schemaIds.length}×{groupDisplay.gherkinIds.length})
                                      </Box>
                                    )}
                                  </Box>
                                  {showMultipleSchemas ? (
                                    // Show multiple schemas for N:1 and M:N
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                      {leftSchemas.map(schema => (
                                        <Box key={schema.id}>
                                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                            {schema.name}
                                          </Typography>
                                          <Typography variant="caption" color="text.secondary" noWrap>
                                            {schema.description || 'No description'}
                                          </Typography>
                                        </Box>
                                      ))}
                                    </Box>
                                  ) : (
                                    // Show single schema for 1:1 or 1:N
                                    <Box>
                                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                        {leftSchemas[0]?.name || 'Unknown Schema'}
                                      </Typography>
                                      <Typography variant="caption" color="text.secondary" noWrap>
                                        {leftSchemas[0]?.description || 'No description'}
                                      </Typography>
                                    </Box>
                                  )}
                                </Box>

                                {/* Arrow Icon with Relation Type */}
                                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                                  <LinkIcon sx={{ color: 'primary.main', fontSize: 28 }} />
                                  <Box
                                    sx={{
                                      px: 1,
                                      py: 0.25,
                                      borderRadius: 1,
                                      fontSize: '0.7rem',
                                      fontWeight: 'bold',
                                      ...getRelationBadge(relationType),
                                    }}
                                  >
                                    {relationType}
                                  </Box>
                                </Box>

                                {/* Gherkin (Right) - Single for 1:1 and N:1, Multiple for 1:N and M:N */}
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                                      Gherkin Scenario{showMultipleGherkins ? 's' : ''}
                                    </Typography>
                                    {isManyToOne && (
                                      <Box sx={{ px: 1, py: 0.25, borderRadius: 1, fontSize: '0.7rem', fontWeight: 'bold', ...getRelationBadge(RelationType.MANY_TO_ONE) }}>
                                        N:1 ({groupDisplay.schemaIds.length})
                                      </Box>
                                    )}
                                  </Box>
                                  {showMultipleGherkins ? (
                                    // Show multiple gherkins for 1:N and M:N
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                      {rightGherkins.map(gherkin => (
                                        <Box key={gherkin.id}>
                                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                            {gherkin.name}
                                          </Typography>
                                          <Typography variant="caption" color="text.secondary" noWrap>
                                            {gherkin.description || 'No description'}
                                          </Typography>
                                        </Box>
                                      ))}
                                    </Box>
                                  ) : (
                                    // Show single gherkin for 1:1 or N:1
                                    <Box>
                                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                        {rightGherkins[0]?.name || 'Unknown Scenario'}
                                      </Typography>
                                      <Typography variant="caption" color="text.secondary" noWrap>
                                        {rightGherkins[0]?.description || 'No description'}
                                      </Typography>
                                    </Box>
                                  )}
                                </Box>

                                {/* Remove Button */}
                                <Button
                                  size="small"
                                  color="error"
                                  onClick={() => {
                                    // Remove all pairs in this group
                                    const updatedMappings = mappings.filter((m) => !groupDisplay.pairs.some((p) => {
                                      const leftSchemaId = normalizeId(p.schemaId);
                                      const leftGherkinId = normalizeId(p.gherkinId);
                                      const rightSchemaId = normalizeId(m.schemaId);
                                      const rightGherkinId = normalizeId(m.gherkinId);
                                      return leftSchemaId === rightSchemaId && leftGherkinId === rightGherkinId;
                                    }));
                                    setMappings(updatedMappings.map((m, idx) => ({ ...m, displayOrder: idx })));
                                    notify(`Removed ${groupDisplay.pairs.length} pair(s). Click Save to persist changes.`, { type: 'info' });
                                  }}
                                  sx={{ minWidth: 'auto', px: 1, flexShrink: 0 }}
                                >
                                  Remove
                                </Button>
                              </Box>
                            </ListItem>
                          );
                        })}
                      </List>
                    )}
                  </CardContent>
                </Card>

                {/* Unmapped Items Section */}
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Create New Mappings
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      Select schemas (left) and gherkin scenarios (right) to create batch mappings
                    </Typography>

                    <Box sx={{ display: 'flex', gap: 3, mt: 2, flexDirection: { xs: 'column', md: 'row' } }}>
                      {/* Available Schemas */}
                      <Box sx={{ flex: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                            Available Schemas ({selectedSchemaIds.size} selected)
                          </Typography>
                          <Box sx={{ display: 'flex', gap: 1 }}>
                            {selectedSchemaIds.size > 0 && (
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={handleClearSchemaSelection}
                                sx={{ fontSize: '0.75rem' }}
                              >
                                Clear
                              </Button>
                            )}
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={handleSelectAllSchemas}
                              sx={{ fontSize: '0.75rem' }}
                            >
                              Select All
                            </Button>
                          </Box>
                        </Box>
                        <List sx={{ maxHeight: 400, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>
                          {schemas.filter(schema => !mappings.some(m => m.schemaId === schema.id)).length === 0 ? (
                            <Typography color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
                              All schemas are mapped
                            </Typography>
                          ) : (
                            schemas.filter(schema => !mappings.some(m => m.schemaId === schema.id)).map((schema) => (
                              <ListItemButton
                                key={schema.id}
                                selected={selectedSchemaIds.has(schema.id!)}
                                onClick={() => toggleSchemaSelection(schema.id!)}
                                sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
                              >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                                  <Box
                                    sx={{
                                      width: 20,
                                      height: 20,
                                      border: '2px solid',
                                      borderColor: selectedSchemaIds.has(schema.id!) ? 'primary.main' : 'divider',
                                      bgcolor: selectedSchemaIds.has(schema.id!) ? 'primary.main' : 'transparent',
                                      borderRadius: 1,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.75rem',
                                      color: 'white',
                                    }}
                                  >
                                    {selectedSchemaIds.has(schema.id!) ? '✓' : ''}
                                  </Box>
                                  <ListItemText
                                    primary={schema.name}
                                    secondary={schema.description || 'No description'}
                                    primaryTypographyProps={{ noWrap: true }}
                                    secondaryTypographyProps={{ noWrap: true }}
                                  />
                                </Box>
                              </ListItemButton>
                            ))
                          )}
                        </List>
                      </Box>

                      {/* Available Gherkins */}
                      <Box sx={{ flex: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                            Available Gherkin Scenarios ({selectedGherkinIds.size} selected)
                          </Typography>
                          <Box sx={{ display: 'flex', gap: 1 }}>
                            {selectedGherkinIds.size > 0 && (
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={handleClearGherkinSelection}
                                sx={{ fontSize: '0.75rem' }}
                              >
                                Clear
                              </Button>
                            )}
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={handleSelectAllGherkins}
                              sx={{ fontSize: '0.75rem' }}
                            >
                              Select All
                            </Button>
                          </Box>
                        </Box>
                        <List sx={{ maxHeight: 400, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>
                          {filteredGherkins.length === 0 ? (
                            <Typography color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
                              No scenarios found for selected convert code
                            </Typography>
                          ) : (
                            filteredGherkins.filter(gherkin => !mappings.some(m => m.gherkinId === gherkin.id)).map((gherkin) => (
                              <ListItemButton
                                key={gherkin.id}
                                selected={selectedGherkinIds.has(gherkin.id!)}
                                onClick={() => toggleGherkinSelection(gherkin.id!)}
                                sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
                              >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                                  <Box
                                    sx={{
                                      width: 20,
                                      height: 20,
                                      border: '2px solid',
                                      borderColor: selectedGherkinIds.has(gherkin.id!) ? 'success.main' : 'divider',
                                      bgcolor: selectedGherkinIds.has(gherkin.id!) ? 'success.main' : 'transparent',
                                      borderRadius: 1,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.75rem',
                                      color: 'white',
                                    }}
                                  >
                                    {selectedGherkinIds.has(gherkin.id!) ? '✓' : ''}
                                  </Box>
                                  <ListItemText
                                    primary={gherkin.name}
                                    secondary={gherkin.description || 'No description'}
                                    primaryTypographyProps={{ noWrap: true }}
                                    secondaryTypographyProps={{ noWrap: true }}
                                  />
                                </Box>
                              </ListItemButton>
                            ))
                          )}
                        </List>
                      </Box>
                    </Box>

                    {/* Selection Summary and Batch Match Button */}
                    {(selectedSchemaIds.size > 0 || selectedGherkinIds.size > 0) && (
                      <Alert severity="info" sx={{ mt: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Typography variant="body2">
                            {selectedSchemaIds.size > 0 && selectedGherkinIds.size > 0
                              ? `Ready to create ${selectedSchemaIds.size * selectedGherkinIds.size} mapping(s)`
                              : `Selected: ${selectedSchemaIds.size} schema(s), ${selectedGherkinIds.size} scenario(s)`}
                          </Typography>
                          {selectedSchemaIds.size > 0 && selectedGherkinIds.size > 0 && (
                            <Button
                              variant="contained"
                              color="success"
                              size="small"
                              onClick={handleBatchMatch}
                            >
                              Match All
                            </Button>
                          )}
                        </Box>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              </Box>
            )}
          </>
        )}

        {!selectedSpecification && !loadingSpecifications && (
          <Box sx={{ textAlign: 'center', py: 8 }}>
            <Typography variant="h6" color="text.secondary">
              Please select a specification to begin
            </Typography>
          </Box>
        )}

        <SchemaGherkinExportDialog
          open={exportDialogOpen}
          onClose={() => setExportDialogOpen(false)}
          specificationName={selectedSpecification?.name || ''}
          specificationId={selectedSpecification?.id}
          convertCodes={convertCodes}
          selectedConvertCode={selectedConvertCode}
          schemas={schemas}
          gherkins={filteredGherkins}
          mappings={mappings}
          groupedMappings={groupedMappingDisplay}
        />

        <Dialog open={leaveConfirmOpen} onClose={handleCancelLeave} maxWidth="xs" fullWidth>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary">
              You have unsaved schema-gherkin mappings. If you leave now, the changes will be lost.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCancelLeave}>Cancel</Button>
            <Button variant="contained" color="error" onClick={handleConfirmLeave}>
              Leave without saving
            </Button>
          </DialogActions>
        </Dialog>
      </Paper>
    </Container>
  );
};

export default SchemaGherkinLabelPage;
