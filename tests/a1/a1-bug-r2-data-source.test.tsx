import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { publicApi, workspaceDataApi } from '../../src/services/api';
import { isAvailable } from '../../src/services/client';

// BUG-R2-26 (N-05): khách, người xem, tài khoản còn mật khẩu tạm đọc API công khai; nhà nghiên cứu, quản trị đọc /regions/{id}/...

let me: { role: string; must_change_password: boolean } | null = null;
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => ({ me }) }));
const { useDataSource } = await import('../../src/features/map/useMapData');

it.each([
  ['khách', null, 'pub'],
  ['viewer', { role: 'viewer', must_change_password: false }, 'pub'],
  ['researcher còn mật khẩu tạm', { role: 'researcher', must_change_password: true }, 'pub'],
  ['researcher', { role: 'researcher', must_change_password: false }, 'ws'],
  ['admin', { role: 'admin', must_change_password: false }, 'ws'],
] as const)('useDataSource_%s', (_name, who, scope) => {
  me = who;
  const { result } = renderHook(() => useDataSource());
  expect(result.current.scope).toBe(scope);
  expect(result.current.api).toBe(scope === 'ws' ? workspaceDataApi : publicApi);
});

it('routeKhuLamViec_coTrongStageApis', () => {
  for (const p of ['/regions/36/grid', '/regions/36/months', '/regions/36/values?month=2023-07', '/regions/36/cells/5']) {
    expect(isAvailable('GET', p), p).toBe(true);
  }
  expect(isAvailable('GET', '/regions/36/cells/x')).toBe(false);
});
