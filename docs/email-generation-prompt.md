# Sample email generation prompt

Prompt used to generate synthetic support emails with ChatGPT (a different model
from the one used for extraction, so the same model does not both write and solve
the test cases).

**Purpose:** test the intent taxonomy, not invent it. The prompt deliberately does
not mention the intent categories: emails are generated from a description of the
product and the inbox, then classified with the taxonomy to find gaps (many emails
in `other`), overlaps (intents often confused) and unused intents.

**Size:** 100 emails, in 5 batches of 20, in the same ChatGPT conversation.
Generated emails carry **no labels**: classification is done afterwards, never by
the generator.

**Before committing generated emails:** check that no real person, company,
domain, IBAN or VAT number slipped in.

---

## Prompt (first batch)

```text
You are helping me build a realistic test dataset of inbound emails.

Context: "Tallyo" is a fictional B2B SaaS company selling a web app for team
time-tracking and invoicing. Customers are small and medium European businesses.
Plans: Starter, Pro, Business, billed monthly or yearly in euro. Customers have an
account ID (format ACC-12345) and receive invoices (format INV-2026-0042).

Write 20 emails received by Tallyo's shared customer inbox
(support@tallyo.example). Write them as a real inbox would receive them: a
realistic mix of everything customers and others send to such an address.

Vary across the batch:
- Sender role: account owner, finance/accounting, end user, developer, agency
  managing several client accounts, prospective customer.
- Tone: polite, frustrated, angry, terse, rambling, overly formal.
- Length: from one line to several paragraphs.
- Clarity: clear and complete; vague; missing key information; containing
  contradictory details (e.g. two different dates or amounts for the same thing);
  several unrelated requests in one email.
- Format: about two thirds plain text, one third HTML.
- Threads: about one third are replies containing earlier messages quoted below
  (e.g. "On 12/03/2026, Tallyo Support wrote: > ..."), with 2 to 4 messages in
  total.
- English level: mostly fluent, some non-native speakers.
- Dates: mostly European format (DD/MM/YYYY or written out); some relative
  ("last Tuesday", "end of the month").
- Amounts: mostly euro in various formats (€49, 49,00 EUR, 1.234,50 €); very
  occasionally another currency.

Data rules (strict):
- All people, companies and products other than Tallyo are fictional.
- Email addresses use only example.com, example.org or example.net domains.
- Any IBAN, VAT number, phone number or postal address must be invented; never
  reuse real ones or well-known sample values.
- Do not include attachments; at most mention that something "is attached".

Output: a single JSON array, no commentary before or after. Each element:
{
  "id": "gen-001",
  "subject": "...",
  "from_name": "...",
  "from_email": "...",
  "sent_at": "2026-03-14T09:12:00+01:00",
  "format": "text" | "html",
  "body": "full raw body, including any quoted earlier messages"
}

Do not add any field describing what the email is about, its category, intent or
priority.
```

## Prompt (following batches)

```text
Next batch: 20 more emails, ids gen-021 to gen-040 (then 041–060, and so on).
Same rules and output format. Do not repeat situations, senders or phrasings
from earlier batches; keep the same overall variety.
```

## Prompt (round 3: sensitive data)

The first two rounds (gen-001–200) contained no IBANs or VAT numbers, most likely
because of the rule against real-looking values. Round 3 (gen-201–300) was
requested in the same conversation with placeholders instead, so that the values
could be filled outside the model:

```text
Next batch: 100 more emails, with placeholder for related sensitive data, like
iban, vat and similar that i will replace and populate later
```

The model chose the placeholder names (`[IBAN]`, `[VAT_NUMBER]`, `[BIC]`, …). They
are filled by `npm run data:fill-placeholders`; see
[data/generated/README.md](../data/generated/README.md). The script assigns
each email a country from its content (or from the email id when the content does
not say), so the dataset covers several EU IBAN and VAT formats.
