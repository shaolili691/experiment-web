# Language Convention Converter Page

## Overview
The Language Convention Converter page allows users to automatically convert and refactor code using AI models. It provides a user-friendly interface similar to VS Code's Copilot for code conversion based on custom prompts.

## Features

### 1. **Code Input Area (Left Side)**
   - Multi-line code editor for pasting source code
   - **Format Code** button - Automatically formats code with proper indentation
   - **Copy** button - Copies the source code to clipboard with visual feedback

### 2. **Configuration Panel (Top)**
   - **AI Model Selector** - Choose from multiple AI models:
     - GPT-4
     - GPT-3.5 Turbo
     - Claude 3
     - Gemini Pro
   
   - **Target Language Selector** - Select the target programming language:
     - JavaScript, TypeScript, Python, Java, C#, C++, Go, Rust
   
   - **Custom Prompt Input** - Enter specific conversion instructions
   
   - **Convert Button** - Triggers the conversion process
   - **Reset Button** - Clears all inputs

### 3. **Converted Code Output (Right Side)**
   - Displays the automatically converted and formatted code
   - **Copy** button - Copies converted code to clipboard
   - **Download** button - Downloads converted code as a file

## Component Structure

```
LanguageConventionPage.tsx
├── State Management (sourceCode, selectedModel, prompt, etc.)
├── Helper Functions
│   ├── formatCode() - Formats code with proper indentation
│   ├── handleFormatSource() - Formats source code
│   ├── handleConvert() - Processes conversion request
│   ├── handleCopyToClipboard() - Clipboard operations
│   ├── handleDownloadCode() - File download
│   └── handleReset() - Resets all states
├── UI Layout
│   ├── Control Panel (Model, Language, Prompt selectors)
│   ├── Source Code Editor
│   └── Converted Code Display
└── Icon Components (from react-icons)
```

## API Integration

The page uses the `conversionService` to communicate with the backend API. 

### Required Backend Endpoints

1. **POST `/code-conversion/convert`**
   - Request Body:
     ```json
     {
       "sourceCode": "string",
       "targetLanguage": "string",
       "aiModel": "string",
       "customPrompt": "string"
     }
     ```
   - Response:
     ```json
     {
       "convertedCode": "string"
     }
     ```

2. **GET `/code-conversion/models`** (Optional)
   - Returns list of available AI models

3. **GET `/code-conversion/languages`** (Optional)
   - Returns list of supported programming languages

## Usage

### To Add to Menu
The page is accessible via route `/language-convention`. To add it to the main menu, update your menu configuration to include:
- Label: "Language Convention"
- Icon: Any suitable icon (suggestion: code conversion icon)
- Path: "/language-convention"

### Example Menu Entry
```tsx
{
  name: 'LanguageConvention',
  icon: 'CodeIcon',
  label: 'Language Convention',
  path: '/language-convention',
  resource: 'languageConvention',
}
```

## Styling

The component uses Material-UI (MUI) for styling with:
- Responsive grid layout (6 columns on desktop, 12 on mobile)
- Beautiful gradient header for the control panel
- Scrollable code areas with custom scrollbars
- Smooth transitions and hover effects
- Dark code display area for better readability

## Dependencies

- `@mui/material` - UI components
- `react-icons` - Icon library
- `axios` - HTTP client
- `react-router-dom` - Routing

All dependencies are already installed in the project.

## Installation & Setup

1. **Component Files Created:**
   - `/src/pages/LanguageConvention/LanguageConventionPage.tsx`
   - `/src/pages/LanguageConvention/LanguageConventionPage.css`

2. **Service File Created:**
   - `/src/services/conversionService.ts`

3. **App.js Updated:**
   - Added import for `LanguageConventionPage`
   - Added import for `CustomRoutes` and `Route`
   - Added custom route: `/language-convention`

4. **Environment Configuration:**
   - Uses `REACT_APP_API_URL` environment variable
   - Falls back to `http://localhost:5180/api`

## Future Enhancements

- Add syntax highlighting using `react-syntax-highlighter` or Monaco Editor
- Support for code snippet history
- Batch conversion for multiple files
- Integration with source control systems
- Real-time preview during conversion
- Custom theme support
- Integration with more AI models

## Error Handling

The component includes:
- Input validation for empty code and prompts
- API error handling with user-friendly messages
- Loading states with visual feedback
- Network error detection

## Notes

- The application requires authentication (Bearer token from localStorage)
- Code formatting is performed locally using a simple indentation algorithm
- The actual code conversion is done by the backend AI service
- Large code files may take longer to process
