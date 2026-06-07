import axios from 'axios';

export interface SchemaGherkin {
  id?: string | number;
  schemaId?: string | number;
  gherkinId?: string | number;
  description?: string;
  matchedAt?: string;
  matchedBy?: string;
  displayOrder?: number;
  specificationId?: string | number;
  convertedcodesId?: string | number;
}

export interface SchemaGherkinResponse {
  success: boolean;
  data?: SchemaGherkin | SchemaGherkin[];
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

const normalizeListData = (raw: any): SchemaGherkin[] => {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return raw.data;
  }
  if (raw && typeof raw === 'object') {
    return [raw];
  }
  return [];
};

/**
 * Service for SchemaGherkin relationship management
 */
export const schemaGherkinService = {
  /**
   * Get all schema-gherkin mappings
   * @returns Promise with schema-gherkin mappings
   */
  getSchemaGherkins: async (): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Get schema-gherkins error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schema-gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schema-gherkins',
      };
    }
  },

  /**
   * Get schema-gherkin mapping by ID
   * @param id SchemaGherkin ID
   * @returns Promise with schema-gherkin mapping
   */
  getSchemaGherkinById: async (id: string | number): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins/${id}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Get schema-gherkin by id error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schema-gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schema-gherkin',
      };
    }
  },

  /**
   * Get schema-gherkin mappings by specification ID
   * @param specificationId Specification ID
   * @returns Promise with schema-gherkin mappings
   */
  getSchemaGherkinsBySpecificationId: async (specificationId: string | number): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins/specification/${specificationId}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      // Silently return error for 404, let caller handle it
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        throw error; // Throw to trigger fallback in caller
      }

      console.error('Get schema-gherkins by specification error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schema-gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schema-gherkins',
      };
    }
  },

  /**
   * Get schema-gherkin mappings by specification and convertCode IDs
   * @param specificationId Specification ID
   * @param convertCodeId ConvertCode ID
   * @returns Promise with schema-gherkin mappings
   */
  getSchemaGherkinsBySpecificationAndConvertCodeId: async (
    specificationId: string | number,
    convertCodeId: string | number
  ): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins/specification/${specificationId}/convertedcodes/${convertCodeId}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      // Return empty array for 404 (no mappings found)
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return {
          success: true,
          data: [],
        };
      }

      console.error('Get schema-gherkins by specification and convertCode error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schema-gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schema-gherkins',
      };
    }
  },

  /**
   * Create schema-gherkin mapping
   * @param schemaGherkin SchemaGherkin data
   * @returns Promise with created schema-gherkin mapping
   */
  createSchemaGherkin: async (schemaGherkin: SchemaGherkin): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins`;
      const response = await axios.post(url, schemaGherkin, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Create schema-gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to create schema-gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while creating schema-gherkin',
      };
    }
  },

  /**
   * Batch create or update schema-gherkin mappings
   * @param mappings Array of schema-gherkin mappings
   * @returns Promise with created/updated mappings
   */
  batchSaveSchemaGherkins: async (mappings: SchemaGherkin[]): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins`;
      const response = await axios.post(url, mappings, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Batch save schema-gherkins error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to batch save schema-gherkins',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while batch saving schema-gherkins',
      };
    }
  },

  /**
   * Clear all schema-gherkin mappings for a specification and convertCode
   * @param specificationId Specification ID
   * @param convertCodeId ConvertCode ID
   * @returns Promise with delete result
   */
  clearMappingsBySpecificationAndConvertCode: async (
    specificationId: string | number,
    convertCodeId: string | number
  ): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      
      // First, fetch all mappings for this specification and convertCode
      const getUrl = `${API_BASE_URL}/SchemaGherkins/specification/${specificationId}/convertedcodes/${convertCodeId}`;
      const getResponse = await axios.get(getUrl, { headers });
      
      const mappings = normalizeListData(getResponse.data);
      const idsToDelete = mappings
        .map((m: any) => m.id)
        .filter((id: any): id is number => id !== undefined && id !== null);

      // If no mappings to delete, return success
      if (idsToDelete.length === 0) {
        return {
          success: true,
          data: [],
        };
      }

      // Delete all mappings using the batch delete endpoint
      const deleteUrl = `${API_BASE_URL}/SchemaGherkins/batch`;
      const deleteResponse = await axios.delete(deleteUrl, {
        headers,
        data: idsToDelete,
      });

      return {
        success: true,
        data: deleteResponse.data,
      };
    } catch (error) {
      console.error('Clear mappings error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to clear mappings',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while clearing mappings',
      };
    }
  },

  /**
   * Update schema-gherkin mapping
   * @param id SchemaGherkin ID
   * @param schemaGherkin Updated data
   * @returns Promise with updated schema-gherkin mapping
   */
  updateSchemaGherkin: async (id: string | number, schemaGherkin: SchemaGherkin): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins/${id}`;
      const response = await axios.put(url, schemaGherkin, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Update schema-gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to update schema-gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while updating schema-gherkin',
      };
    }
  },

  /**
   * Delete schema-gherkin mapping
   * @param id SchemaGherkin ID
   * @returns Promise with delete result
   */
  deleteSchemaGherkin: async (id: string | number): Promise<SchemaGherkinResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/SchemaGherkins/${id}`;
      const response = await axios.delete(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Delete schema-gherkin error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to delete schema-gherkin',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while deleting schema-gherkin',
      };
    }
  },
};

export default schemaGherkinService;
