// 版本号单一来源校验：src/core/version.ts 是唯一来源，另两处必须与它一致（改错任何一处 npm test 先红）。
import { describe, expect, it } from 'vitest';
import gradleRaw from '../../android/app/build.gradle?raw';
import pkgRaw from '../../package.json?raw';
import { APP_BUILD, APP_VERSION } from './version';

describe('version single source', () => {
  it('version.ts 的 APP_VERSION 与 package.json、build.gradle versionName 一致', () => {
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    const gradleName = /versionName\s+"([^"]+)"/.exec(gradleRaw)?.[1];
    expect(pkg.version).toBe(APP_VERSION);
    expect(gradleName).toBe(APP_VERSION);
  });

  it('versionCode 是正整数、APP_BUILD 是 YYYY-MM-DD', () => {
    const gradleCode = Number(/versionCode\s+(\d+)/.exec(gradleRaw)?.[1]);
    expect(Number.isInteger(gradleCode) && gradleCode > 0).toBe(true);
    expect(APP_BUILD).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});