import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { ToastProvider } from './components/Toast';
import { AuthProvider } from './features/auth/AuthContext';
import { useScrollableRegions } from './hooks/useScrollableRegions';
import { router } from './routes';
import type { ApiError } from './services/types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => n < 1 && ![401, 403, 404, 409, 422, 501].includes((e as ApiError).status), refetchOnWindowFocus: false, staleTime: 15_000 },
  },
});

export default function App() {
  useScrollableRegions();
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
