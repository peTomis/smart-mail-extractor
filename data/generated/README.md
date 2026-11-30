# Generated emails

300 synthetic support emails for the fictional SaaS company "Tallyo", generated
with ChatGPT using the prompt in
[docs/email-generation-prompt.md](../../docs/email-generation-prompt.md), in batches
of 20 and in three rounds of 100:

| Round | Emails | Purpose |
|---|---|---|
| 1 | gen-001–100 | Define the intent taxonomy |
| 2 | gen-101–200 | Check the taxonomy on emails it was not built on |
| 3 | gen-201–300 | Cover sensitive data (IBAN, VAT numbers, company and bank details) that rounds 1–2 never contained |

All people, companies, addresses, account IDs, invoice numbers and amounts are
fictional. Emails carry no labels; the intent classification is in
[taxonomy-review.md](taxonomy-review.md).

## Files

| File | Content |
|---|---|
| `incoming-email.raw.json` | The emails exactly as generated. In round 3, sensitive values are placeholders such as `[IBAN]` or `[VAT_NUMBER]` |
| `incoming-email.json` | The dataset used by the app: placeholders replaced with fictional values |
| `placeholder-values.json` | Every substitution: email, placeholder, value and, for IBANs and VAT numbers, whether the value is valid and why not |

`incoming-email.json` and `placeholder-values.json` are produced by
`npm run data:fill-placeholders` ([src/scripts/fill-placeholders.mts](../../src/scripts/fill-placeholders.mts))
and must not be edited by hand.

**Why placeholders.** Round 3 asked the generator to leave sensitive values as
placeholders instead of inventing them, so that no real-looking IBAN or VAT number
could come from the model. The script fills them deterministically:

- **IBANs** have the correct length for the country and a valid mod-97 checksum.
- **VAT numbers** follow the country's format.
- **Every third IBAN and every third VAT number is invalid on purpose** (wrong
  checksum, wrong length, missing country prefix). `placeholder-values.json`
  records which ones, so it is also the expected result for the validation tests.
- The country is taken from the email when it says so (e.g. "our Italian
  company"), otherwise derived from the email id.
- Values that must agree are kept consistent: Tallyo's own bank details in gen-225
  and gen-244 are the same; VAT amount and total in gen-281 are computed from the
  net amount.

## Known anomalies (kept on purpose)

These came out of the generation and are kept as test cases rather than fixed:

| Email | Anomaly | What it tests |
|---|---|---|
| `gen-006` | Invalid sender address with a space: `camille.rost enne@example.fr` | Input validation at ingestion: the email is processed, the sender is flagged as invalid, never corrected or guessed |
| `gen-061` | Invalid sender address with a space: `alina.drev enska@example.org` | Same as above |
| `gen-267` | Invalid sender address with a space: `marius.veld anes@example.com` | Same as above |
| `gen-058` | Leftover generation text in the body: "a fictional-name-independent accounting platform" | Robustness to odd text in the body |

Sender domains include `example.fr` besides the reserved `example.com`, `.org` and
`.net`; all addresses are invented and never receive mail.
