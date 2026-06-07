import axios from 'axios';

export interface Schema {
  id?: string | number;
  specificationId?: string | number;
  name: string;
  definition?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SchemaResponse {
  success: boolean;
  data?: Schema | Schema[];
  error?: string;
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';

/**
 * Transform frontend schema to backend format
 * Frontend uses 'definition' (singular), backend expects 'definitions' (plural)
 */
const toBackendSchema = (schema: Schema): any => {
  const { definition, ...rest } = schema;
  return {
    ...rest,
    definitions: definition, // Convert definition -> definitions
  };
};

/**
 * Transform backend schema to frontend format
 * Backend returns 'definitions' (plural), frontend uses 'definition' (singular)
 */
const toFrontendSchema = (backendSchema: any): Schema => {
  const { definitions, ...rest } = backendSchema;
  return {
    ...rest,
    definition: definitions, // Convert definitions -> definition
  };
};

/**
 * Service for Schema management
 */
export const schemaService = {
  /**
   * Get all schemas
   * @returns Promise with schemas data
   */
  getSchemas: async (): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const url = `${API_BASE_URL}/Schema`;
      const response = await axios.get(url, { headers });
      let data = response.data;

      // If response has a nested data property, extract it
      if (data && typeof data === 'object' && data.data) {
        data = data.data;
      }

      // Handle single item response
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        data = [data];
      } else if (!Array.isArray(data)) {
        data = [];
      }

      // Transform backend format to frontend format
      const transformedData = data.map((item: any) => toFrontendSchema(item));

      return {
        success: true,
        data: transformedData || [],
      };
    } catch (error) {
      console.error('Get schemas error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schemas',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schemas',
      };
    }
  },

  /**
   * Get schema by ID
   * @param id Schema ID
   * @returns Promise with schema data
   */
  getSchemaById: async (id: string | number): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const url = `${API_BASE_URL}/Schema/${id}`;
      const response = await axios.get(url, { headers });
      let data = response.data;

      // If response has a nested data property, extract it
      if (data && typeof data === 'object' && data.data) {
        data = data.data;
      }

      // Transform backend format to frontend format
      const transformedData = toFrontendSchema(data);

      return {
        success: true,
        data: transformedData,
      };
    } catch (error) {
      console.error('Get schema error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schema',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schema',
      };
    }
  },

  /**
   * Get schemas by specification ID
   * @param specificationId Specification ID
   * @returns Promise with schemas data for this specification
   */
  getSchemasBySpecificationId: async (specificationId: string | number): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const url = `${API_BASE_URL}/Schema/specification/${specificationId}`;
      const response = await axios.get(url, { headers });
      
      // Handle response structure: { success: true, data: [...], message: "..." }
      let data = response.data;
      
      // If response has a nested data property, extract it
      if (data && typeof data === 'object' && data.data) {
        data = data.data;
      }

      // Handle single item response
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        data = [data];
      } else if (!Array.isArray(data)) {
        data = [];
      }

      // Transform backend format to frontend format
      const transformedData = data.map((item: any) => toFrontendSchema(item));

      return {
        success: true,
        data: transformedData || [],
      };
    } catch (error) {
      console.error('Get schemas by specification error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch schemas',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching schemas',
      };
    }
  },

  /**
   * Create schema
   * @param schema Schema data
   * @returns Promise with created schema
   */
  createSchema: async (schema: Schema): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Transform frontend format to backend format
      const backendSchema = toBackendSchema(schema);

      const url = `${API_BASE_URL}/Schema`;
      const response = await axios.post(url, backendSchema, { headers });

      // Transform response back to frontend format
      const transformedData = toFrontendSchema(response.data);

      return {
        success: true,
        data: transformedData,
      };
    } catch (error) {
      console.error('Create schema error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to create schema',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while creating schema',
      };
    }
  },

  /**
   * Update schema
   * @param id Schema ID
   * @param schema Schema data
   * @returns Promise with updated schema
   */
  updateSchema: async (id: string | number, schema: Schema): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Transform frontend format to backend format
      const backendSchema = toBackendSchema(schema);

      const url = `${API_BASE_URL}/Schema/${id}`;
      const response = await axios.put(url, backendSchema, { headers });

      // Transform response back to frontend format
      const transformedData = toFrontendSchema(response.data);

      return {
        success: true,
        data: transformedData,
      };
    } catch (error) {
      console.error('Update schema error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to update schema',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while updating schema',
      };
    }
  },

  /**
   * Delete schema
   * @param id Schema ID
   * @returns Promise with deletion result
   */
  deleteSchema: async (id: string | number): Promise<SchemaResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const url = `${API_BASE_URL}/Schema/${id}`;
      const response = await axios.delete(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Delete schema error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to delete schema',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while deleting schema',
      };
    }
  },
};

export default schemaService;
