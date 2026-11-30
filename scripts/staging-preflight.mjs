import { existsSync, readFileSync } from 'node:fs';
const requiredFiles = [
  '.env',
  'docker-compose.staging.yml',
  'apps/storefront/Dockerfile',
  'apps/api/Dockerfile',
  'apps/worker/Dockerfile',
  'sql/006_checkout_manual_payment_intents_v1_4.sql',
  'sql/007_verified_payments_kitchen_and_order_access_v1_5.sql',
];
const missing = requiredFiles.filter((file) => !existsSync(file));
if (missing.length) {
  console.error(`Missing: ${missing.join(', ')}`);
  process.exit(1);
}
const env = readFileSync('.env', 'utf8');
const placeholders = env.split('\n').filter((line) => line.includes('<replace'));
if (placeholders.length) {
  console.error('Replace these placeholders before startup:\n' + placeholders.join('\n'));
  process.exit(1);
}
console.log('Staging file and placeholder preflight passed.');
