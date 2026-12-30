// An example of the command that signup-test runs: node ci/email-validation/examples/signup-check.mjs
// It reads "field, tab, address" lines and prints "field, tab, address, tab, decision". In your project, call the function
// your signup form uses in place of `decide`. Do not call one that creates an account or sends an email.
import { createInterface } from 'node:readline';

/** @param {string} field @param {string} email */
async function decide(field, email) {
  const res = await fetch('https://api.email-validation.org/v1/validate', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.EV_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
    signal: AbortSignal.timeout(35_000),
  });
  // A refused key or an outage is no answer about the address: stop, so that the test fails instead of guessing.
  if (!res.ok) throw new Error(`Email check: HTTP ${res.status}`);
  const { action, reason } = await res.json();
  if (field === 'newsletter_email' && action === 'send_with_caution') return 'block';
  return action === 'remove' && reason !== 'mailbox_full' ? 'block' : 'allow';
}

for await (const line of createInterface({ input: process.stdin })) {
  const [field, email] = line.split('\t');
  if (field && email) console.log(`${field}\t${email}\t${await decide(field, email)}`);
}
