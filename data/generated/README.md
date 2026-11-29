# Generated emails

`incoming-email.json` contains 200 synthetic support emails for the fictional SaaS
company "Tallyo", generated with ChatGPT using the prompt in
[docs/email-generation-prompt.md](../../docs/email-generation-prompt.md), in batches
of 20 and in two rounds of 100: the first (gen-001–100) was used to define the
intent taxonomy, the second (gen-101–200) only to check it.

All people, companies, addresses, account IDs, invoice numbers and amounts are
fictional. Emails carry no labels; the intent classification used to define the
taxonomy is in [taxonomy-review.md](taxonomy-review.md).

## Known anomalies (kept on purpose)

These came out of the generation and are kept as test cases rather than fixed:

| Email | Anomaly | What it tests |
|---|---|---|
| `gen-006` | Invalid sender address with a space: `camille.rost enne@example.fr` | Input validation at ingestion: the email is processed, the sender is flagged as invalid, never corrected or guessed |
| `gen-061` | Invalid sender address with a space: `alina.drev enska@example.org` | Same as above |
| `gen-058` | Leftover generation text in the body: "a fictional-name-independent accounting platform" | Robustness to odd text in the body |

Sender domains include `example.fr` besides the reserved `example.com`, `.org` and
`.net`; all addresses are invented and never receive mail.
