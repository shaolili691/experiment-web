import axios from 'axios';

export interface ConvertCodeRecord {
  id?: string | number;
  specificationId?: string | number;
  gherkinCode: string;
  codeType?: number; // 1 = Gherkin, 2 = Playwright
  aiMode?: string;
  prompt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConvertCodeResponse {
  success: boolean;
  data?: ConvertCodeRecord;
  error?: string;
}

export interface ConvertCodeListResponse {
  success: boolean;
  data?: ConvertCodeRecord[];
  error?: string;
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';

/**
 * Service for ConvertCode table management
 */
export const convertCodeService = {
  /**
   * Get convert code records by specification id
   * @param specificationId Specification ID
   */
  getRecordsBySpecificationId: async (
    specificationId: string | number
  ): Promise<ConvertCodeListResponse> => {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const normalizeArray = (raw: any): ConvertCodeRecord[] => {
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

    try {
      const exactUrl = `${API_BASE_URL}/ConvertCode/specification/${specificationId}`;
      const exactResponse = await axios.get(exactUrl, { headers });
      const exactData = normalizeArray(exactResponse.data);

      return {
        success: true,
        data: exactData,
      };
    } catch (exactError) {
      try {
        const queryUrl = `${API_BASE_URL}/ConvertCode?specificationId=${specificationId}&pageNumber=1&pageSize=200`;
        const queryResponse = await axios.get(queryUrl, { headers });
        const queryData = normalizeArray(queryResponse.data).filter((item: any) => {
          const sid = item.specificationId ?? item.SpecificationId;
          return String(sid) === String(specificationId);
        });

        return {
          success: true,
          data: queryData,
        };
      } catch (queryError) {
        try {
          const allUrl = `${API_BASE_URL}/ConvertCode`;
          const allResponse = await axios.get(allUrl, { headers });
          const allData = normalizeArray(allResponse.data).filter((item: any) => {
            const sid = item.specificationId ?? item.SpecificationId;
            return String(sid) === String(specificationId);
          });

          return {
            success: true,
            data: allData,
          };
        } catch (error) {
          console.error('Get convert code by specification error:', error);

          if (axios.isAxiosError(error)) {
            return {
              success: false,
              error: error.response?.data?.message || error.message || 'Failed to fetch convert codes',
            };
          }

          return {
            success: false,
            error: 'An unexpected error occurred while fetching convert codes',
          };
        }
      }
    }
  },

  /**
   * Save ConvertCode record
   * @param record Convert code record data
   * @returns Promise with saved record
   */
  saveRecord: async (record: ConvertCodeRecord): Promise<ConvertCodeResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // If has ID, update; otherwise create
      const isUpdate = !!record.id;
      const method = isUpdate ? 'put' : 'post';
      const url = isUpdate
        ? `${API_BASE_URL}/ConvertCode/save/${record.id}`
        : `${API_BASE_URL}/ConvertCode/save`;

      console.log(`Sending ${method.toUpperCase()} request to:`, url);
      console.log('Record data:', record);

      const response = await axios[method](url, record, { 
        headers,
        timeout: 10000, // 10 second timeout
      });

      console.log('Save response:', response.data);

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('Save convert code record error:', error);
      
      if (axios.isAxiosError(error)) {
        const errorMessage = error.response?.data?.message 
          || error.response?.data?.error 
          || error.message 
          || (error.code === 'ECONNABORTED' ? 'Request timeout - backend may not be responding' : 'Failed to save record');
        
        return {
          success: false,
          error: errorMessage,
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred while saving record',
      };
    }
  },
};

export default convertCodeService;
