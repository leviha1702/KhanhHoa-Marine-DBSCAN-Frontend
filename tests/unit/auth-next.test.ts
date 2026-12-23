import { describe, expect, it } from 'vitest';
import { homeFor, nextFor } from '../../src/features/auth/AuthContext';

describe('homeFor (API thật)', () => {
  it.each([
    ['admin', '/app/quan-tri/vung'],
    ['researcher', '/app/chay'],
    ['viewer', '/'],
  ] as const)('homeFor_%s', (role, expected) => {
    expect(homeFor(role)).toBe(expected);
  });
});

describe('nextFor (chặn chuyển hướng mở, F1.1)', () => {
  it.each([
    ['null', 'admin', null, '/app/quan-tri/vung'],
    ['URL tuyệt đối', 'admin', 'https://evil.example', '/app/quan-tri/vung'],
    ['protocol-relative //', 'researcher', '//evil.example', '/app/chay'],
    ['backslash /\\', 'researcher', '/\\evil.example', '/app/chay'],
    ['viewer vào /app', 'viewer', '/app/du-lieu', '/'],
    ['researcher vào trang quản trị', 'researcher', '/app/quan-tri/vung', '/app/chay'],
    ['researcher vào trang được phép', 'researcher', '/app/mang-luoi?region=36', '/app/mang-luoi?region=36'],
    ['admin vào trang quản trị', 'admin', '/app/quan-tri/tai-khoan', '/app/quan-tri/tai-khoan'],
    ['viewer vào trang công khai', 'viewer', '/so-sanh', '/so-sanh'],
  ] as const)('nextFor_%s', (_name, role, next, expected) => {
    expect(nextFor(role, next)).toBe(expected);
  });
});
