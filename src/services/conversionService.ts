import axios from 'axios';

export interface ConversionRequest {
  sourceCode: string;
  targetLanguage: string;
  aiModel: string;
  customPrompt: string;
}

export interface ConversionResponse {
  success: boolean;
  data?: string;
  error?: string;
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5180/api';

/**
 * Service for code language convention conversion
 */
export const conversionService = {
  /**
   * Convert code based on the specified model and prompt
   * @param request Conversion request containing source code, target language, AI model, and prompt
   * @returns Promise with converted code or error
   */
  convertCode: async (request: ConversionRequest): Promise<ConversionResponse> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      console.log('Calling conversion API with request:', request);
      const response = await axios.post(
        `${API_BASE_URL}/convertcode/ai`,
        {
          sourceCode: request.sourceCode,
          targetLanguage: request.targetLanguage,
          aiModel: request.aiModel,
          customPrompt: request.customPrompt,
        },
        { headers, timeout: 30000 } // 30 second timeout
      );
      console.log('Conversion API response:', response.data);

      return {
        success: true,
        data: response.data?.convertedCode || response.data,
      };
    } catch (error) {
      console.error('Conversion API error:', error);
      
      if (axios.isAxiosError(error)) {
        let errorMessage = 'Conversion failed';
        
        if (error.code === 'ECONNABORTED') {
          errorMessage = 'Request timeout - backend is taking too long to respond. Please try again.';
        } else if (error.response?.status === 404) {
          errorMessage = 'API endpoint not found. Please check if the backend server is running.';
        } else if (error.response?.status === 500) {
          errorMessage = 'Server error: ' + (error.response?.data?.message || 'Internal server error');
        } else if (error.response?.data?.message) {
          errorMessage = error.response.data.message;
        } else if (error.message) {
          errorMessage = error.message;
        }
        
        return {
          success: false,
          error: errorMessage,
        };
      }

      return {
        success: false,
        error: 'An unexpected error occurred during conversion',
      };
    }
  },

  /**
   * Get available AI models
   * @returns Promise with list of available models
   */
  getAvailableModels: async (): Promise<string[]> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await axios.get(
        `${API_BASE_URL}/code-conversion/models`,
        { headers }
      );

      return response.data?.models || [];
    } catch (error) {
      console.error('Failed to fetch available models:', error);
      return [];
    }
  },

  /**
   * Get available programming languages
   * @returns Promise with list of available languages
   */
  getAvailableLanguages: async (): Promise<string[]> => {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await axios.get(
        `${API_BASE_URL}/code-conversion/languages`,
        { headers }
      );

      return response.data?.languages || [];
    } catch (error) {
      console.error('Failed to fetch available languages:', error);
      return [];
    }
  },
};

export default conversionService;
