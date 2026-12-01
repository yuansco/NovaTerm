import assert from 'node:assert/strict';
import test from 'node:test';
import { compareVersions } from '../dist/shared/version.js';

test('compareVersions compares semantic versions accurately', () => {
  assert.equal(compareVersions('v1.0.3', '1.0.2'), 1);
  assert.equal(compareVersions('1.1.0', '1.0.9'), 1);
  assert.equal(compareVersions('v2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.0.2', 'v1.0.2'), 0);
  assert.equal(compareVersions('1.0.1', '1.0.2'), -1);
  assert.equal(compareVersions('1.0.2', '1.0.2.1'), -1);
});
