import axios from 'axios';

export interface ZNotationCode {
  id?: string | number;
  name?: string;
  code: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SpecificationResponse {
  success: boolean;
  data?: ZNotationCode | ZNotationCode[];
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

const normalizeListData = (raw: any): ZNotationCode[] => {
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
 * Service for Z Notation Specification management
 */
export const specificationService = {
  /**
   * Get all specifications
   */
  getSpecifications: async (): Promise<SpecificationResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Specification`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: normalizeListData(response.data),
      };
    } catch (error) {
      console.error('Get specifications error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch specifications',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching specifications',
      };
    }
  },

  /**
   * Get one specification by ID
   */
  getSpecificationById: async (id: string | number): Promise<SpecificationResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Specification/${id}`;
      const response = await axios.get(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Get specification by id error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to fetch specification',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while fetching specification',
      };
    }
  },

  /**
   * Create a specification
   */
  createSpecification: async (spec: ZNotationCode): Promise<SpecificationResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Specification`;
      const response = await axios.post(url, spec, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Create specification error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to create specification',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while creating specification',
      };
    }
  },

  /**
   * Update a specification
   */
  updateSpecification: async (id: string | number, spec: ZNotationCode): Promise<SpecificationResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Specification/${id}`;
      const response = await axios.put(url, spec, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Update specification error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to update specification',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while updating specification',
      };
    }
  },

  /**
   * Delete a specification
   */
  deleteSpecification: async (id: string | number): Promise<SpecificationResponse> => {
    try {
      const headers = buildHeaders();
      const url = `${API_BASE_URL}/Specification/${id}`;
      const response = await axios.delete(url, { headers });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Delete specification error:', error);

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: error.response?.data?.message || error.message || 'Failed to delete specification',
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while deleting specification',
      };
    }
  },

  /**
   * Backward-compatible method used by existing pages.
   * Returns specification list.
   */
  getCode: async (): Promise<SpecificationResponse> => {
    return specificationService.getSpecifications();
  },

  /**
   * Backward-compatible save method used by existing pages.
   */
  saveCode: async (spec: ZNotationCode): Promise<SpecificationResponse> => {
    if (spec.id) {
      return specificationService.updateSpecification(spec.id, spec);
    }

    return specificationService.createSpecification(spec);
  },
};

export default specificationService;
