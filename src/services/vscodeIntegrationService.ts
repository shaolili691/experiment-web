/**
 * VS Code Copilot Chat Integration Service
 * Provides integration with VS Code's built-in AI chat capabilities
 */

export interface VSCodeChatRequest {
  prompt: string;
  sourceCode: string;
  targetLanguage: string;
}

export interface VSCodeChatResponse {
  success: boolean;
  data?: string;
  error?: string;
  isVSCodeEnvironment: boolean;
}

/**
 * Check if running in VS Code Webview environment
 */
const isVSCodeEnvironment = (): boolean => {
  return !!(window as any).vscode;
};

/**
 * Get VS Code API instance
 */
const getVSCodeAPI = () => {
  return (window as any).vscode?.postMessage;
};

/**
 * Service for VS Code Copilot Chat integration
 */
export const vscodeIntegrationService = {
  /**
   * Check if VS Code Copilot is available
   */
  isAvailable: (): boolean => {
    return isVSCodeEnvironment();
  },

  /**
   * Send code conversion request to VS Code Copilot Chat
   */
  convertWithCopilot: async (request: VSCodeChatRequest): Promise<VSCodeChatResponse> => {
    if (!isVSCodeEnvironment()) {
      return {
        success: false,
        error: 'VS Code environment not detected. Please run this extension in VS Code.',
        isVSCodeEnvironment: false,
      };
    }

    try {
      const postMessage = getVSCodeAPI();
      if (!postMessage) {
        throw new Error('VS Code API not available');
      }

      // Construct the conversion prompt
      const fullPrompt = `Convert the following Z Notation code to ${request.targetLanguage}.

Additional instructions: ${request.prompt}

Z Notation Code:
\`\`\`
${request.sourceCode}
\`\`\`

Please provide only the converted code without any explanations.`;

      // Send message to VS Code extension
      const messageId = `conversion-${Date.now()}`;
      
      return new Promise((resolve) => {
        // Set up one-time message listener
        const handleMessage = (event: MessageEvent) => {
          const message = event.data;
          if (message.id === messageId) {
            window.removeEventListener('message', handleMessage);
            
            if (message.success) {
              resolve({
                success: true,
                data: message.data,
                isVSCodeEnvironment: true,
              });
            } else {
              resolve({
                success: false,
                error: message.error || 'Conversion failed',
                isVSCodeEnvironment: true,
              });
            }
          }
        };

        window.addEventListener('message', handleMessage);

        // Send message to VS Code
        postMessage({
          command: 'convertCode',
          id: messageId,
          prompt: fullPrompt,
          targetLanguage: request.targetLanguage,
          sourceCode: request.sourceCode,
        });

        // Timeout after 30 seconds
        setTimeout(() => {
          window.removeEventListener('message', handleMessage);
          resolve({
            success: false,
            error: 'Conversion request timed out',
            isVSCodeEnvironment: true,
          });
        }, 30000);
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to communicate with VS Code',
        isVSCodeEnvironment: true,
      };
    }
  },

  /**
   * Map AI model names to VS Code compatible model identifiers
   */
  getModelIdentifier: (modelId: string): string => {
    const modelMap: Record<string, string> = {
      'gpt-4': 'copilot-gpt-4',
      'gpt-3.5-turbo': 'copilot-gpt-3.5',
      'claude-3': 'claude-3-opus',
      'gemini-pro': 'gemini-pro',
    };
    return modelMap[modelId] || modelId;
  },

  /**
   * Get the current VS Code Copilot model in use
   */
  getCurrentModel: (): string | null => {
    if (!isVSCodeEnvironment()) return null;
    
    try {
      const vscodeData = sessionStorage.getItem('vscode-copilot-model');
      return vscodeData || 'gpt-4'; // Default to GPT-4
    } catch (error) {
      console.error('Failed to get current model:', error);
      return null;
    }
  },

  /**
   * Send a message to VS Code extension
   */
  sendMessage: (command: string, data: any): void => {
    if (!isVSCodeEnvironment()) {
      console.warn('Not in VS Code environment');
      return;
    }

    try {
      const postMessage = getVSCodeAPI();
      if (postMessage) {
        postMessage({ command, ...data });
      }
    } catch (error) {
      console.error('Failed to send message to VS Code:', error);
    }
  },
};

export default vscodeIntegrationService;
