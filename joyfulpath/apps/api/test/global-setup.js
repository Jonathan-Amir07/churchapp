/** Recreates the test database schema and seeds it before the e2e run. */
const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  require('./e2e-env');
  const cwd = path.resolve(__dirname, '../../../packages/database');
  const env = { ...process.env, SEED_DEMO: 'true' };
  const run = (cmd) => execSync(cmd, { cwd, env, stdio: 'pipe' });

  run('npx prisma migrate reset --force --skip-seed --skip-generate');
  run('node prisma/seed.js');
};
