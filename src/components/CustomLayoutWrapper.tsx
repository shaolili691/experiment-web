// CustomLayoutWrapper.tsx
import { Box, Card } from '@mui/material';
import type { ReactNode } from 'react';

type CustomLayoutWrapperProps = {
  children?: ReactNode;
};

const CustomLayoutWrapper = ({ children }: CustomLayoutWrapperProps) => {
  return (
    <Box sx={{ p: 2, backgroundColor: '#f7f7f7', minHeight: '100vh', width: '100%', boxSizing: 'border-box' }}>
      <Card
        sx={{
          p: 2,
          boxShadow: 2,
          borderRadius: 2,
          width: '100%',
          maxWidth: '100%',
          boxSizing: 'border-box',
          overflowX: 'hidden',
        }}
      >
        {children}
      </Card>
    </Box>
  );
};

export default CustomLayoutWrapper;
