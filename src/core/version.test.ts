// 版本号单一来源校验：src/core/version.ts 是唯一来源，另两处必须与它一致（改错任何一处 npm test 先红）。
import { describe, expect, it } from 'vitest';
import gradleRaw from '../../android/app/build.gradle?raw';
import lastRaw from '../../docs/last-version.json?raw';
import pkgRaw from '../../package.json?raw';
import { APP_BUILD, APP_VERSION } from './version';

function gradleCodeOf(raw: string): number {
  return Number(/versionCode\s+(\d+)/.exec(raw)?.[1]);
}
function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
// docs/last-version.json 记最近一次已发布的版本与 versionCode（每次发版后更新为该次发布值）。
function checkVersionRecord(
  last: { version?: string; versionCode?: number },
  appVersion: string,
  code: number,
) {
  expect(last.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(Number.isInteger(last.versionCode) && (last.versionCode as number) > 0).toBe(true);
  const cmp = compareSemver(appVersion, last.version as string);
  expect(cmp).toBeGreaterThanOrEqual(0);
  if (cmp === 0) expect(code).toBeGreaterThanOrEqual(last.versionCode as number);
  else expect(code).toBeGreaterThan(last.versionCode as number);
}

describe('version single source', () => {
  it('version.ts 的 APP_VERSION 与 package.json、build.gradle versionName 一致', () => {
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    const gradleName = /versionName\s+"([^"]+)"/.exec(gradleRaw)?.[1];
    expect(pkg.version).toBe(APP_VERSION);
    expect(gradleName).toBe(APP_VERSION);
  });

  it('versionCode 是正整数、APP_BUILD 是 YYYY-MM-DD', () => {
    const gradleCode = gradleCodeOf(gradleRaw);
    expect(Number.isInteger(gradleCode) && gradleCode > 0).toBe(true);
    expect(APP_BUILD).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  // 规则：版本号不能比已发布记录低；同版本号时 versionCode ≥ 已发布值（相等 = 刚发完版，更高 = 同版本热修）；
  // 升了版本号则 versionCode 必须大于已发布值（漏升 versionCode 会红，已安装用户才不会收不到更新提示）。
  it('当前版本与 versionCode 对得上已发布记录', () => {
    checkVersionRecord(JSON.parse(lastRaw), APP_VERSION, gradleCodeOf(gradleRaw));
  });

  it('同版本：versionCode 相等（发版后）或更高（热修复）都通过，更低失败', () => {
    const last = { version: '0.12.0', versionCode: 38 };
    expect(() => checkVersionRecord(last, '0.12.0', 38)).not.toThrow();
    expect(() => checkVersionRecord(last, '0.12.0', 39)).not.toThrow();
    expect(() => checkVersionRecord(last, '0.12.0', 37)).toThrow();
  });

  it('升版本：versionCode 必须大于已发布值；版本号倒退失败', () => {
    const last = { version: '0.12.0', versionCode: 38 };
    expect(() => checkVersionRecord(last, '0.12.1', 38)).toThrow();
    expect(() => checkVersionRecord(last, '0.12.1', 39)).not.toThrow();
    expect(() => checkVersionRecord(last, '0.11.9', 39)).toThrow();
  });
});
