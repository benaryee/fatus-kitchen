import assert from 'node:assert/strict';
import test from 'node:test';
import { renderVerificationEmail } from '../src/verification-email.ts';

test('verification email carries the link in text and escaped HTML with a stable message id', () => {
  const verificationUrl = 'https://fatukitchens.com/verify-email?token=abc&x="<y>"';
  const email = renderVerificationEmail({
    tokenId: '22222222-2222-4222-8222-222222222222',
    recipient: 'customer@example.com',
    verificationUrl,
  });
  assert.match(email.text, /verify-email\?token=abc/);
  assert.ok(email.text.includes(verificationUrl));
  assert.ok(email.html.includes('token=abc&amp;x=&quot;&lt;y&gt;&quot;'));
  assert.ok(!email.html.includes('"<y>"'));
  assert.equal(email.messageId, '<verify-22222222-2222-4222-8222-222222222222@fatukitchens.com>');
});
