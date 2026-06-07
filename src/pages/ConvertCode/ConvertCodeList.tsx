import {
  List,
  Datagrid,
  TextField,
  TopToolbar,
  CreateButton,
  FunctionField,
  EditButton,
  BulkDeleteButton,
  TextInput,
  SelectInput,
  useDataProvider,
} from 'react-admin';
import {
  Box,
  Button,
  Container,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import { BarChart3, Eye, GitCompare, BookOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import DeleteWithConfirmButton from '../../components/DeleteWithConfirmButton.tsx';
import ConvertCodeAnalysis from './ConvertCodeAnalysis.tsx';
import ConvertCodeScenarioDialog from './ConvertCodeScenarioDialog.tsx';
import ConvertCodeReportDialog from './ConvertCodeReportDialog.tsx';

const truncateText = (text: string | undefined | null, maxLength = 50) => {
  if (!text) {
    return '-';
  }

  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

const ListActions = ({
  onAnalysisOpen,
  onReportOpen,
  reportLoading,
}: {
  onAnalysisOpen: () => void;
  onReportOpen: () => void;
  reportLoading: boolean;
}) => (
  <TopToolbar
    sx={{
      mb: 2,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 1,
      flexWrap: 'nowrap',
      overflowX: 'auto',
      '& .RaCreateButton-root, & .MuiButton-root': {
        whiteSpace: 'nowrap',
        borderRadius: '12px',
        flexShrink: 0,
        minHeight: 40,
      },
      '& .RaCreateButton-root': {
        minWidth: 132,
        paddingLeft: '16px',
        paddingRight: '16px',
      },
      '& .MuiButton-startIcon': {
        marginRight: '6px',
      },
    }}
  >
    <CreateButton
      label="New Record"
      sx={{
        top: '-5px',
        minWidth: 'fit-content',
        whiteSpace: 'nowrap',
        '& span': {
          marginRight: '2px',
        },
      }}
    />
    <Button
      color="info"
      onClick={onAnalysisOpen}
      sx={{ textTransform: 'capitalize', '& span': { marginRight: '4px' } }}
      title="Compare two records"
    >
      <GitCompare size={18} />
      Analysis
    </Button>
    <Button
      color="primary"
      onClick={onReportOpen}
      disabled={reportLoading}
      sx={{ textTransform: 'capitalize', '& span': { marginRight: '4px' } }}
      title="Generate grammatical correctness report"
    >
      <BarChart3 size={18} />
      {reportLoading ? 'Generating...' : 'Report'}
    </Button>
  </TopToolbar>
);

const AIModelFilterInput = (props: any) => {
  const dataProvider = useDataProvider();
  const [aiModels, setAiModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAIModels = async () => {
      try {
        setLoading(true);
        const response = await dataProvider.getList('AIModel', {
          pagination: { page: 1, perPage: 100 },
          sort: { field: 'id', order: 'ASC' },
          filter: {},
        });
        setAiModels(response.data || []);
      } catch (error) {
        console.error('Failed to load AI models:', error);
        setAiModels([]);
      } finally {
        setLoading(false);
      }
    };

    loadAIModels();
  }, [dataProvider]);

  return (
    <SelectInput
      {...props}
      source="aiMode"
      label="AI Mode"
      choices={aiModels}
      optionText="name"
      optionValue="name"
      disabled={loading}
      sx={{ minWidth: 180, flex: '0 0 180px' }}
      emptyText="All"
    />
  );
};

const SpecificationFilterInput = (props: any) => {
  const dataProvider = useDataProvider();
  const [specifications, setSpecifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSpecifications = async () => {
      try {
        setLoading(true);
        const response = await dataProvider.getList('Specification', {
          pagination: { page: 1, perPage: 200 },
          sort: { field: 'id', order: 'ASC' },
          filter: {},
        });

        const rows = response.data || [];
        const choices = rows.map((item: any) => ({
          id: String(item.id),
          name: item.name ? `${item.id} - ${item.name}` : `Specification ${item.id}`,
        }));
        setSpecifications(choices);
      } catch (error) {
        console.error('Failed to load specifications:', error);
        setSpecifications([]);
      } finally {
        setLoading(false);
      }
    };

    loadSpecifications();
  }, [dataProvider]);

  return (
    <SelectInput
      {...props}
      source="specificationId"
      label="Specification"
      choices={specifications}
      optionText="name"
      optionValue="id"
      disabled={loading}
      sx={{ minWidth: 200, flex: '0 0 200px' }}
      emptyText="All"
    />
  );
};

const RecordActions = ({
  record,
  onScenarioOpen,
}: {
  record?: any;
  onScenarioOpen: (record: any) => void;
}) => {
  const navigate = useNavigate();
  if (!record) return null;

  return (
    <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center', alignItems: 'center', flexWrap: 'nowrap' }}>
      <Tooltip title="View" arrow>
        <IconButton
          size="small"
          onClick={() => navigate(`/ConvertCode/view/${record.id}`)}
          aria-label="View"
        >
          <Eye size={18} />
        </IconButton>
      </Tooltip>
      <Tooltip title="Edit" arrow>
        <Box component="span" sx={{ display: 'inline-flex' }}>
          <EditButton record={record} label="" sx={{ minWidth: 0, px: 0.5 }} />
        </Box>
      </Tooltip>
      <Tooltip title="Scenario" arrow>
        <IconButton
          size="small"
          color="secondary"
          onClick={() => onScenarioOpen(record)}
          aria-label="Scenario"
        >
          <BookOpen size={18} />
        </IconButton>
      </Tooltip>
      <DeleteWithConfirmButton record={record} resource="ConvertCode" compact />
    </Box>
  );
};

const ConvertCodeList = (props: any) => {
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [selectedScenarioRecord, setSelectedScenarioRecord] = useState<any | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);

  const handleOpenScenario = (record: any) => {
    setSelectedScenarioRecord(record);
    setScenarioOpen(true);
  };

  const handleCloseScenario = () => {
    setScenarioOpen(false);
    setSelectedScenarioRecord(null);
  };

  const filters = [
    <SpecificationFilterInput key="specificationId" alwaysOn />,
    <AIModelFilterInput key="aiMode" alwaysOn />,
    <TextInput
      key="prompt"
      source="prompt"
      label="Prompt"
      alwaysOn
      sx={{ minWidth: 180, flex: '1 1 180px' }}
    />,
  ];

  return (
    <>
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
          ConvertCode List
        </Typography>
        <List
          sx={{
            mt: 0,
            '& .RaList-toolbar': {
              border: '1px solid #dbe3ef',
              borderRadius: '16px',
              px: 2.25,
              py: 1.5,
              background: 'linear-gradient(180deg, #ffffff 0%, #f8fbff 100%)',
              boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              flexWrap: 'wrap',
              overflowX: 'visible',
            },
            '& .RaList-toolbar > *': {
              minWidth: 0,
            },
            '& .RaList-actions': {
              flex: '0 0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 1,
              flexWrap: 'nowrap',
              whiteSpace: 'nowrap',
              marginLeft: 'auto',
              minWidth: 390,
            },
            '& .RaFilterForm': {
              flex: '1 1 0',
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              flexWrap: 'nowrap',
              overflowX: 'hidden',
              width: '100%',
            },
            '& .RaFilterFormInput': {
              mb: 0,
              flex: '0 0 auto',
            },
            '& .RaFilterFormInput:nth-of-type(1)': {
              flex: '0 0 150px',
            },
            '& .RaFilterFormInput:nth-of-type(2)': {
              flex: '0 0 130px',
            },
            '& .RaFilterFormInput:nth-of-type(3)': {
              flex: '1 1 160px',
              minWidth: 160,
            },
            '& .RaFilterFormInput .MuiInputBase-root': {
              backgroundColor: '#ffffff',
              borderRadius: '12px',
            },
            '& .RaFilterFormInput .MuiOutlinedInput-notchedOutline': {
              borderColor: '#cbd5e1',
            },
            '& .RaFilterFormInput .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: '#2563eb',
            },
          }}
          empty={false}
          {...props}
          perPage={10}
          actions={
            <ListActions
              onAnalysisOpen={() => setAnalysisOpen(true)}
              onReportOpen={() => setReportOpen(true)}
              reportLoading={reportLoading}
            />
          }
          filters={filters}
          filterDefaultValues={{}}
          debounce={500}
        >
          <Datagrid
            rowClick={false}
            isRowSelectable={() => true}
            bulkActionButtons={<BulkDeleteButton label="Batch Delete" />}
            sx={{
              tableLayout: 'fixed',
              width: '100%',
              minWidth: 0,
              '& .RaDatagrid-headerCell': {
                textAlign: 'center',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              },
              '& .RaDatagrid-rowCell': {
                textAlign: 'center',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              },
              '& .RaDatagrid-headerCell.column-id, & .RaDatagrid-rowCell.column-id': {
                width: '50px !important',
                minWidth: '50px !important',
                maxWidth: '50px !important',
              },
              '& .RaDatagrid-headerCell.column-aiMode, & .RaDatagrid-rowCell.column-aiMode': {
                width: '100px !important',
                minWidth: '100px !important',
                maxWidth: '100px !important',
              },
              '& .RaDatagrid-headerCell.column-prompt, & .RaDatagrid-rowCell.column-prompt': {
                width: '180px !important',
                minWidth: '180px !important',
                maxWidth: '180px !important',
              },
              '& .RaDatagrid-headerCell.column-gherkinCode, & .RaDatagrid-rowCell.column-gherkinCode': {
                width: '260px !important',
                minWidth: '260px !important',
                maxWidth: '260px !important',
              },
              '& .RaDatagrid-headerCell.column-createdAt, & .RaDatagrid-rowCell.column-createdAt': {
                width: '120px !important',
                minWidth: '120px !important',
                maxWidth: '120px !important',
              },
              '& .RaDatagrid-headerCell.column-operations, & .RaDatagrid-rowCell.column-operations': {
                width: '250px !important',
                minWidth: '250px !important',
                maxWidth: '250px !important',
              },
            }}
          >
            <TextField source="id" label="Id" cellClassName="column-id" headerClassName="column-id" />
            <TextField source="aiMode" label="AiMode" cellClassName="column-aiMode" headerClassName="column-aiMode" />
            <FunctionField
              source="prompt"
              label="Prompt"
              cellClassName="column-prompt"
              headerClassName="column-prompt"
              render={(record: any) => {
                const prompt = record?.prompt || '';

                return (
                  <Tooltip title={prompt || '-'} arrow>
                    <Typography variant="body2" noWrap>
                      {truncateText(prompt, 36)}
                    </Typography>
                  </Tooltip>
                );
              }}
            />
            <FunctionField
              source="gherkinCode"
              label="Gherkin Code"
              cellClassName="column-gherkinCode"
              headerClassName="column-gherkinCode"
              render={(record: any) => {
                const code = record?.gherkinCode || record?.convertedCode || '';

                return (
                  <Tooltip title={code || '-'} arrow>
                    <Typography variant="body2" noWrap>
                      {truncateText(code, 40)}
                    </Typography>
                  </Tooltip>
                );
              }}
            />
            <FunctionField
              source="createdAt"
              label="CreateAt"
              cellClassName="column-createdAt"
              headerClassName="column-createdAt"
              render={(record: any) => {
                if (!record.createdAt) return '-';
                const date = new Date(record.createdAt);
                return date.toLocaleString('en-NZ', { timeZone: 'Pacific/Auckland' });
              }}
            />
            <FunctionField
              source="operations"
              label="Operations"
              cellClassName="column-operations"
              headerClassName="column-operations"
              render={(record) => <RecordActions record={record} onScenarioOpen={handleOpenScenario} />}
            />
          </Datagrid>
          <ConvertCodeReportDialog
            open={reportOpen}
            onClose={() => setReportOpen(false)}
            onLoadingChange={setReportLoading}
          />
        </List>
      </Container>

      <ConvertCodeAnalysis
        open={analysisOpen}
        onClose={() => setAnalysisOpen(false)}
      />

      <ConvertCodeScenarioDialog
        open={scenarioOpen}
        onClose={handleCloseScenario}
        convertCodeId={selectedScenarioRecord?.id}
        gherkinCode={selectedScenarioRecord?.gherkinCode || selectedScenarioRecord?.convertedCode || ''}
      />

      
    </>
  );
};

export default ConvertCodeList;
