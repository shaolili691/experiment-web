import axios from 'axios';
import { generateMessages } from '@cucumber/gherkin';
import { IdGenerator, SourceMediaType } from '@cucumber/messages';

export interface Gherkin {
  id?: string | number;
  convertCodeId?: string | number;
  name: string;
  definition?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GherkinResponse {
  success: boolean;
  data?: Gherkin | Gherkin[];
  error?: string;
}

export interface GherkinParserResult {
  featureCount: number;
  backgroundCount: number;
  scenarioCount: number;
  stepCount: number;
  setupStepCount: number;
  commentCount: number;
  parseErrorCount: number;
  grammaticalCorrectness: number;
  notes: string;
}

export interface GherkinParserResponse {
  success: boolean;
  data?: GherkinParserResult;
  error?: string;
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';

const buildHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

const normalizeListData = (raw: any): Gherkin[] => {
  if (Array.isArray(raw)) {
    return raw.map((item: any) => toFrontendGherkin(item));
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return raw.data.map((item: any) => toFrontendGherkin(item));
  }
  if (raw && typeof raw === 'object') {
    return [toFrontendGherkin(raw)];
  }
  return [];
};

const collectFeatureStats = (feature: any) => {
  const stats = {
    featureCount: feature ? 1 : 0,
    backgroundCount: 0,
    scenarioCount: 0,
    stepCount: 0,
    setupStepCount: 0,
  };

  const visitChildren = (children: any[] = []) => {
    children.forEach((child) => {
      if (child.background) {
        const backgroundSteps = child.background.steps || [];
        stats.backgroundCount += 1;
        stats.stepCount += backgroundSteps.length;
        stats.setupStepCount += backgroundSteps.length;
      }

      if (child.scenario) {
        const scenarioSteps = child.scenario.steps || [];
        stats.scenarioCount += 1;
        stats.stepCount += scenarioSteps.length;
      }

      if (child.rule) {
        visitChildren(child.rule.children || []);
      }
    });
  };

  visitChildren(feature?.children || []);

  return stats;
};

const localParseGherkinGrammar = (content: string): GherkinParserResult => {
  const envelopes = generateMessages(
    content,
    'convertcode.feature',
    SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    {
      defaultDialect: 'en',
      includeGherkinDocument: true,
      includePickles: false,
      includeSource: false,
      newId: IdGenerator.incrementing(),
    }
  );

  const parseErrors = envelopes
    .map((envelope) => envelope.parseError)
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const document = envelopes.find((envelope) => envelope.gherkinDocument)?.gherkinDocument;
  const stats = collectFeatureStats(document?.feature);
  const commentCount = document?.comments?.length || 0;

  const grammaticalCorrectness = parseErrors.length === 0 ? 100 : Math.max(0, 100 - parseErrors.length * 25);

  let notes = '';
  if (parseErrors.length > 0) {
    const messages = parseErrors
      .map((error) => {
        const line = error.source?.location?.line;
        const column = error.source?.location?.column;
        const locationText = line ? `line ${line}${column ? `:${column}` : ''}` : 'unknown location';
        return `${locationText} - ${error.message}`;
      })
      .slice(0, 3);

    notes = `Parse errors (${parseErrors.length}): ${messages.join(' | ')}`;
  } else {
    const noteParts: string[] = ['Parsed successfully.'];

    if (commentCount > 0) {
      noteParts.push(`Comments ignored: ${commentCount}.`);
    }

    if (stats.backgroundCount > 0) {
      noteParts.push(`Background treated as setup: ${stats.backgroundCount} block(s), ${stats.setupStepCount} step(s).`);
    }

    if (stats.scenarioCount === 0) {
      noteParts.push('No scenario blocks found.');
    }

    notes = noteParts.join(' ');
  }

  return {
    ...stats,
    commentCount,
    parseErrorCount: parseErrors.length,
    grammaticalCorrectness,
    notes,
  };
};

/**
 * Transform frontend gherkin to backend format
 * Frontend uses 'definition', 'convertCodeId'; backend expects 'definitions', 'ConvertCodeId'
 */
const toBackendGherkin = (gherkin: Gherkin): any => {
  const { definition, convertCodeId, ...rest } = gherkin;
  return {
    ...rest,
    definitions: definition, // Convert definition -> definitions
    ConvertCodesId: convertCodeId, // Convert convertCodeId -> ConvertCodeId
  };
};

/**
 * Transform backend gherkin to frontend format
 * Backend returns 'definitions', 'ConvertCodeId'; frontend uses 'definition', 'convertCodeId'
 */
const toFrontendGherkin = (backendGherkin: any): Gherkin => {
  const { definitions, ConvertCodesId, ...rest } = backendGherkin;
  return {
    ...rest,
    definition: definitions, // Convert definitions -> definition
    convertCodeId: ConvertCodesId, // Convert ConvertCodeId -> convertCodeId
  };
};

/**
 * Service for Gherkin management
 */
export const gherkinService = {
  parseGherkinWithParser: async (content: string): Promise<GherkinParserResponse> => {
    try {
      return {
        success: true,
        data: localParseGherkinGrammar(content),
      };
    } catch (error) {
      console.error('Official Gherkin parser error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to parse gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while parsing gherkin',
      };
    }
  },

  /**
   * Get all gherkins
   */
  getGherkins: async (): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Gherkins`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Get gherkins error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching gherkins',
      };
    }
  },

  /**
   * Get gherkin by ID
   */
  getGherkinById: async (id: string | number): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Gherkins/${id}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: toFrontendGherkin(response.data),
      };
    } catch (error) {
      console.error('Get gherkin by id error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching gherkin',
      };
    }
  },

  /**
   * Get gherkins by convertCodeId
   */
  getGherkinsByConvertCodeId: async (convertCodeId: string | number): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Gherkins/convertcode/${convertCodeId}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Get gherkins by convertCodeId error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching gherkins',
      };
    }
  },

  /**
   * Search gherkins with pagination
   */
  searchGherkins: async (
    name?: string,
    convertCodeId?: string | number,
    pageNumber: number = 1,
    pageSize: number = 10
  ): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const params = new URLSearchParams();
      
      if (name) params.append('name', name);
      if (convertCodeId) params.append('convertCodeId', String(convertCodeId));
      params.append('pageNumber', String(pageNumber));
      params.append('pageSize', String(pageSize));

      const url = `${API_BASE_URL}/Gherkins/search?${params.toString()}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Search gherkins error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to search gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while searching gherkins',
      };
    }
  },

  /**
   * Create gherkin
   */
  createGherkin: async (gherkin: Gherkin): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const backendGherkin = toBackendGherkin(gherkin);
      const url = `${API_BASE_URL}/Gherkins`;
      const response = await axios.post(url, backendGherkin, { headers });

      return {
        success: true,
        data: toFrontendGherkin(response.data),
      };
    } catch (error) {
      console.error('Create gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to create gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while creating gherkin',
      };
    }
  },

  /**
   * Update gherkin
   */
  updateGherkin: async (id: string | number, gherkin: Gherkin): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const backendGherkin = toBackendGherkin(gherkin);
      const url = `${API_BASE_URL}/Gherkins/${id}`;
      const response = await axios.put(url, backendGherkin, { headers });

      return {
        success: true,
        data: toFrontendGherkin(response.data),
      };
    } catch (error) {
      console.error('Update gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to update gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while updating gherkin',
      };
    }
  },

  /**
   * Delete gherkin
   */
  deleteGherkin: async (id: string | number): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Gherkins/${id}`;
      const response = await axios.delete(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Delete gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to delete gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while deleting gherkin',
      };
    }
  },

  /**
   * Delete multiple gherkins by ids
   */
  deleteGherkinsByIds: async (ids: Array<string | number>): Promise<GherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Gherkins/batch`;
      const response = await axios.delete(url, {
        headers,
        data: ids,
      });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Batch delete gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to delete gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while deleting gherkins',
      };
    }
  },
};

export default gherkinService;
