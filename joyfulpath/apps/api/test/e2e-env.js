/**
 * Points the API at a dedicated test database (<name>_test) so e2e tests never
 * touch development data. Loaded both by Jest's globalSetup and in every worker.
 */
const path = require('path');
const fs = require('fs');

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const rootEnv = readEnvFile(path.resolve(__dirname, '../../../.env'));
const baseUrl = process.env.E2E_BASE_DATABASE_URL || rootEnv.DATABASE_URL;
if (!baseUrl) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');
}

const url = new URL(baseUrl);
if (!url.pathname.endsWith('_test')) url.pathname = `${url.pathname}_test`;

process.env.DATABASE_URL = url.toString();
process.env.JWT_SECRET =
  'e2e-test-secret-e2e-test-secret-e2e-test-secret-0123456789';
process.env.JWT_EXPIRES_IN = '2h';
process.env.NODE_ENV = 'test';
