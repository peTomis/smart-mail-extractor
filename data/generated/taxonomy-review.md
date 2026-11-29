# Intent taxonomy review

Classification of the generated emails (`incoming-email.json`), used to test the
intent taxonomy. **Labels were assigned by Claude (Opus 5.5) and must be reviewed by
the developer**: they are input for the taxonomy decision, not ground truth.

`fit`: `ok` = clearly one intent; `weak` = ambiguous between two intents or fits
only loosely; `none` = fits no intent.

The emails were generated in three rounds of 100. The first round (gen-001–100)
was used to define the list; the second (gen-101–200) only to check it on emails
the list had not been built on; the third (gen-201–300) was generated to cover
sensitive data (IBAN, VAT numbers, company and bank details) and is heavily skewed
towards sales, contracts and partnerships.

## First pass: initial 9 intents (gen-001–100)

`billing_issue`, `refund_request`, `subscription_change`, `cancellation`,
`account_access`, `account_update`, `technical_issue`, `general_inquiry`, `other`.

Result: fit ok 39, weak 32, none 29. `general_inquiry` (27) and `other` (19) held
almost half of the emails and hid distinct groups: how-to questions, prospects,
feature requests, privacy and compliance requests, security reports and messages
that need no action.

## Second pass: revised 14 intents

Added `how_to_question`, `feature_request`, `sales_inquiry`, `legal_compliance`,
`security_report`, `no_action`; removed `general_inquiry`.

The second round surfaced legal requests unrelated to privacy (gen-119 intellectual
property, gen-128 logo removal, gen-133 terms acceptance). The intent first
introduced as `privacy_compliance` was therefore broadened and renamed
`legal_compliance`.

| round | ok | weak | none | with secondary intents |
|---|---|---|---|---|
| gen-001–100 (used to define the list) | 90 | 10 | 0 | 27 |
| gen-101–200 (check only) | 87 | 13 | 0 | 8 |
| gen-201–300 (sensitive data, check only) | 81 | 19 | 0 | 14 |
| total | 258 | 42 | 0 | 49 |

| intent | gen-001–100 | gen-101–200 | gen-201–300 | total |
|---|---|---|---|---|
| sales_inquiry | 8 | 6 | 44 | 58 |
| how_to_question | 18 | 35 | 1 | 54 |
| billing_issue | 13 | 14 | 13 | 40 |
| technical_issue | 16 | 16 | 0 | 32 |
| other | 7 | 8 | 11 | 26 |
| legal_compliance | 5 | 4 | 9 | 18 |
| no_action | 6 | 4 | 7 | 17 |
| account_update | 6 | 3 | 4 | 13 |
| subscription_change | 5 | 0 | 7 | 12 |
| security_report | 5 | 4 | 1 | 10 |
| feature_request | 2 | 5 | 0 | 7 |
| refund_request | 4 | 0 | 2 | 6 |
| account_access | 4 | 0 | 0 | 4 |
| cancellation | 1 | 1 | 1 | 3 |

Observations:

- **The generator's distribution is not realistic.** In the second round
  `refund_request`, `account_access` and `subscription_change` never appear as the
  primary intent, while `how_to_question` reaches 35%; the third round is
  dominated by `sales_inquiry`. Frequencies say nothing about real traffic; rare
  intents need hand-written test cases.
- **Partnership proposals are the largest group inside `other`**
  (11 of 26: resellers, affiliates, distributors, marketplaces,
  technology alliances). They are kept in `other`: they are a business-development
  matter, outside the scope of a support inbox, and a dedicated intent would not
  change what the operator does with them (forward to the right team).
- **Prospect or existing customer?** The most frequent weak case in the third round:
  commercial questions from senders whose customer status is unclear (no account ID).
  The rule stays: `sales_inquiry` for prospects, `subscription_change` or
  `how_to_question` for existing customers; when unclear, the operator decides.
- **Other recurring weak cases:** messages that cannot be understood without
  earlier history (gen-051 "Please call me", gen-199 "Still waiting").

## Per email (second pass)

| id | subject | primary | secondary | fit | note |
|---|---|---|---|---|---|
| gen-001 | Invoice INV-2026-0042 - incorrect company details | account_update | billing_issue | ok |  |
| gen-002 | Can't log in | account_access |  | ok |  |
| gen-003 | Re: Duplicate payment in February | refund_request | billing_issue | ok |  |
| gen-004 | Question about yearly pricing for 23 employees | sales_inquiry |  | ok |  |
| gen-005 | STOP CHARGING ME | refund_request | cancellation | ok |  |
| gen-006 | Re: Upgrade to Business - ACC-41972 | subscription_change |  | ok |  |
| gen-007 | Time entries disappear after editing | technical_issue |  | ok |  |
| gen-008 | Invoice / new email / employee | billing_issue | account_update, how_to_question | ok |  |
| gen-009 | Re: Renewal amount clarification | refund_request |  | ok |  |
| gen-010 | Collaboration opportunity - sponsored content | no_action |  | ok |  |
| gen-011 | API rate limits | technical_issue | how_to_question | ok |  |
| gen-012 | Payment failed? | billing_issue |  | ok |  |
| gen-013 | Re: Account ownership transfer | account_access | account_update | weak | ownership transfer: access or account data? |
| gen-014 | Formal request for copies of historical invoices | billing_issue |  | ok |  |
| gen-015 | Several client accounts - billing changes | subscription_change | cancellation, account_update, feature_request | ok |  |
| gen-016 | Re: Subscription cancellation confirmation | cancellation |  | ok |  |
| gen-017 | wrong recipient | other |  | weak | not a user; asks to stop reminders |
| gen-018 | Monthly report numbers don't make sense | technical_issue |  | ok |  |
| gen-019 | Data processing agreement and hosting location | legal_compliance |  | ok |  |
| gen-020 | Re: Refund request INV-2026-0318 | subscription_change | refund_request | ok |  |
| gen-021 | VAT charged despite intra-EU registration | billing_issue |  | ok |  |
| gen-022 | timer still running from friday | technical_issue |  | ok |  |
| gen-023 | Re: Security concern regarding shared project | security_report |  | ok |  |
| gen-024 | Delivery Status Notification (Failure) | no_action |  | ok |  |
| gen-025 | Custom fields for time entries | feature_request |  | ok |  |
| gen-026 | Bank transfer instead of credit card | account_update | billing_issue | ok |  |
| gen-027 | Re: Import from previous time tracking system | technical_issue |  | ok |  |
| gen-028 | Application - Customer Success | other |  | ok |  |
| gen-029 | Why was my invoice number skipped? | how_to_question | technical_issue | weak | invoice numbering gap: how-to or bug? |
| gen-030 | Re: Extended trial access | sales_inquiry |  | ok |  |
| gen-031 | Your domain expires soon - action required | no_action |  | ok |  |
| gen-032 | Change working week to Sunday-Thursday | how_to_question |  | ok |  |
| gen-033 | Re: Downgrade and existing project limits | subscription_change |  | ok |  |
| gen-034 | Agency commission statement for Q1 | other |  | ok |  |
| gen-035 | URGENT - invoice sent to customer with internal notes | security_report |  | weak | data exposed by the customer's own mistake |
| gen-036 | Re: Webhook signature verification | technical_issue |  | ok |  |
| gen-037 | Can I have two companies with the same login? | sales_inquiry |  | ok |  |
| gen-038 | Re: Outstanding balance reminder | billing_issue |  | ok |  |
| gen-039 | Accessibility issue with keyboard navigation | technical_issue |  | ok |  |
| gen-040 | Service availability during December | how_to_question |  | ok |  |
| gen-041 | Additional seats charged for the full year | billing_issue |  | ok |  |
| gen-042 | everything is blank | technical_issue |  | ok |  |
| gen-043 | Re: Locked timesheets for February | how_to_question |  | ok |  |
| gen-044 | Invoice received for services we did not purchase | security_report | billing_issue | ok |  |
| gen-045 | Round up to 15 minutes automatically? | how_to_question | feature_request | ok |  |
| gen-046 | Re: Promotional code not applied | billing_issue | refund_request | ok |  |
| gen-047 | Automatic reply: parental leave | no_action |  | ok |  |
| gen-048 | Invitations in another language | how_to_question |  | ok |  |
| gen-049 | Request for deletion of my personal data | legal_compliance |  | ok |  |
| gen-050 | Re: Payment in GBP | billing_issue | how_to_question | ok |  |
| gen-051 | Please call me | other |  | weak | asks for a call, states no topic |
| gen-052 | Consolidated procurement proposal for 8 subsidiaries | sales_inquiry |  | ok |  |
| gen-053 | Re: Scheduled maintenance on Thursday | how_to_question |  | weak | conflicting maintenance windows |
| gen-054 | URGENT: Employee can see everyone's salaries | security_report |  | ok |  |
| gen-055 | Your website has a broken link | technical_issue |  | weak | broken link on the website, not the app |
| gen-056 | Re: Invoice template layout | technical_issue |  | ok |  |
| gen-057 | Billable hourly rate changed retrospectively | how_to_question | feature_request | ok |  |
| gen-058 | Possible integration partnership | other |  | ok |  |
| gen-059 | Re: Workspace restoration | technical_issue |  | ok |  |
| gen-060 | Small questions before our accountant goes away | how_to_question | technical_issue, sales_inquiry | ok |  |
| gen-061 | Unexpected renewal after trial | refund_request | cancellation | ok |  |
| gen-062 | decimal hours | how_to_question |  | ok |  |
| gen-063 | Re: SSO configuration for Business workspace | technical_issue |  | ok |  |
| gen-064 | Request to participate in research study | other |  | ok |  |
| gen-065 | Charged for invited users who never accepted | billing_issue | account_update | ok |  |
| gen-066 | Fwd: Your client invoice is ready | other |  | weak | end client of a customer, not a user |
| gen-067 | Project budget alerts for external contractors | how_to_question | feature_request | ok |  |
| gen-068 | Re: Direct debit mandate | account_update | billing_issue | ok |  |
| gen-069 | Quick question from a freelancer | sales_inquiry |  | ok |  |
| gen-070 | Invitation to submit a quotation - RFQ 26-118 | sales_inquiry |  | ok |  |
| gen-071 | Monday morning, again. | account_access | technical_issue | weak | trusted device expires weekly: access or bug? |
| gen-072 | Re: Incorrect tax calculation on client invoices | technical_issue |  | ok |  |
| gen-073 | Sharing positive feedback | no_action |  | ok |  |
| gen-074 | Deleted client still appears in search | technical_issue |  | ok |  |
| gen-075 | Request for confirmation of insurance coverage | legal_compliance |  | ok |  |
| gen-076 | Re: Exporting project profitability data | how_to_question | subscription_change | ok |  |
| gen-077 | Offline time tracking | sales_inquiry |  | ok |  |
| gen-078 | Re: Credit note allocation | billing_issue |  | ok |  |
| gen-079 | Keyboard shortcuts conflict with browser | how_to_question |  | ok |  |
| gen-080 | Company merger - account consolidation and billing | account_update | subscription_change, billing_issue | ok |  |
| gen-081 | Subscription price increase without notification | billing_issue |  | ok |  |
| gen-082 | dark mode? | feature_request |  | ok |  |
| gen-083 | Re: Recurring invoice generation | technical_issue |  | ok |  |
| gen-084 | Annual subscription recognised as monthly expense | billing_issue |  | ok |  |
| gen-085 | You have been nominated! | no_action |  | ok |  |
| gen-086 | Timesheet approval while manager is absent | how_to_question | feature_request | ok |  |
| gen-087 | Re: Failed authentication after replacing my phone | account_access |  | ok |  |
| gen-088 | Activity log shows actions I didn't perform | security_report |  | ok |  |
| gen-089 | Online demonstration for our management team | sales_inquiry |  | ok |  |
| gen-090 | Re: Removing my payment card | account_update |  | ok |  |
| gen-091 | Weekend hours showing as overtime | how_to_question |  | ok |  |
| gen-092 | Updated supplier onboarding questionnaire | legal_compliance |  | ok |  |
| gen-093 | unsubscribe | account_update |  | ok |  |
| gen-094 | Re: Incorrect currency on historical client invoices | technical_issue |  | ok |  |
| gen-095 | Sandbox environment for integration development | how_to_question |  | ok |  |
| gen-096 | Complaint regarding employee monitoring | legal_compliance |  | ok |  |
| gen-097 | Re: Billing arrangements for seasonal business | subscription_change | sales_inquiry | weak | dormant plan request from an existing customer |
| gen-098 | Wrong hours after midnight | how_to_question | feature_request | ok |  |
| gen-099 | Re: Remittance advice for multiple subscriptions | billing_issue |  | ok |  |
| gen-100 | Questions before rolling out Tallyo to our field teams | how_to_question | sales_inquiry | ok |  |
| gen-101 | Time entries for future dates | how_to_question |  | ok |  |
| gen-102 | Discount agreed during onboarding | billing_issue |  | ok | discount promised verbally |
| gen-103 | Re: Email delivery to client contacts | technical_issue |  | ok |  |
| gen-104 | Request for speaker at operations conference | other |  | ok | speaker invitation |
| gen-105 | Account shows 0 available seats | technical_issue | billing_issue | weak | paid seats not available: bug or billing? |
| gen-106 | Re: Purchase order number on renewal invoice | billing_issue | account_update | ok | PO number required on invoice |
| gen-107 | Hours recorded against wrong project for 3 months | how_to_question |  | ok |  |
| gen-108 | FW: Delivery scheduled for Monday | no_action |  | weak | misdirected email (delivery logistics), not for Tallyo |
| gen-109 | API pagination behaves differently with filters | how_to_question | technical_issue | ok |  |
| gen-110 | Re: Customer statement balance | technical_issue |  | ok |  |
| gen-111 | Can employees see their utilisation targets? | how_to_question |  | ok |  |
| gen-112 | Please provide a paid receipt | billing_issue |  | ok |  |
| gen-113 | Re: Browser notification permissions | technical_issue |  | ok |  |
| gen-114 | Proposal: localisation into Croatian and Slovenian | no_action |  | ok | unsolicited offer |
| gen-115 | You closed the chat while I was typing | technical_issue |  | weak | complaint about the support chat |
| gen-116 | Re: Public holidays missing from calendar | how_to_question |  | ok |  |
| gen-117 | Restrict invoice creation to approved expenses | how_to_question |  | ok |  |
| gen-118 | Account credit following bank dispute | billing_issue |  | ok |  |
| gen-119 | Report of potentially infringing content | legal_compliance |  | ok | intellectual property notice |
| gen-120 | Re: Search results limited to first 50 customers | technical_issue |  | ok |  |
| gen-121 | Today's date is yesterday | technical_issue |  | ok |  |
| gen-122 | Billing contact needs restricted access | how_to_question |  | ok |  |
| gen-123 | Re: Unrecognised workspace invitation | security_report |  | ok | suspicious invitations |
| gen-124 | Training session reschedule | other |  | weak | reschedule a paid onboarding session |
| gen-125 | Invoice footer displays old bank account | technical_issue |  | ok |  |
| gen-126 | Are you hiring graduates? | other |  | ok | job application |
| gen-127 | Re: Splitting a fixed-price invoice | how_to_question |  | ok |  |
| gen-128 | Please remove our company logo from your website | legal_compliance |  | ok | request to remove logo from website |
| gen-129 | Billing page says annual, app says monthly | billing_issue |  | ok | contradiction monthly vs annual |
| gen-130 | Re: Concurrent edits to time entries | how_to_question |  | ok |  |
| gen-131 | Your new logo looks like a competitor's | no_action |  | ok | feedback |
| gen-132 | Financial year ending in September | how_to_question |  | ok |  |
| gen-133 | Cannot accept terms on behalf of employer | legal_compliance | how_to_question | ok | employee asked to accept terms of service |
| gen-134 | Re: Card transaction merchant name | feature_request | billing_issue | ok |  |
| gen-135 | Time tracking for internal projects only | sales_inquiry |  | ok |  |
| gen-136 | Quarterly billing | sales_inquiry |  | weak | unclear if customer or prospect |
| gen-137 | Re: Invoice email reply address | how_to_question |  | ok |  |
| gen-138 | Security disclosure - exposed internal identifiers | security_report |  | ok | responsible disclosure |
| gen-139 | Different hourly cost for temporary employees | how_to_question |  | ok |  |
| gen-140 | Re: Invoice dispute received from our client | how_to_question |  | ok |  |
| gen-141 | Nothing to approve? | technical_issue |  | ok |  |
| gen-142 | Request for temporary billing grace period | billing_issue |  | ok | grace period |
| gen-143 | Partnership enquiry from bookkeeping practice | other |  | weak | reseller partnership: sales or partnership? |
| gen-144 | Re: File upload rejected | technical_issue |  | ok |  |
| gen-145 | Default project sorting | feature_request |  | ok |  |
| gen-146 | Invoice disputed in insolvency proceedings | billing_issue |  | ok | insolvency administrator |
| gen-147 | Re: Wrong project assigned by automatic suggestion | how_to_question |  | ok |  |
| gen-148 | Price shown when adding card was different | billing_issue |  | ok | contradiction 59 vs 69 vs 70.21 EUR |
| gen-149 | Paper invoices by post | account_update |  | weak | paper invoices by post |
| gen-150 | Re: Project templates shared across departments | how_to_question |  | ok |  |
| gen-151 | Calendar integration permissions | how_to_question |  | ok |  |
| gen-152 | Fwd: Invoice INV-2026-0837 | security_report |  | ok | another company's invoice received |
| gen-153 | Unable to copy last week's timesheet | technical_issue |  | ok |  |
| gen-154 | Re: Contractual notice period | cancellation | billing_issue | ok | contradiction 15 vs 30 days notice |
| gen-155 | Multiple languages on a single invoice | how_to_question |  | ok |  |
| gen-156 | Could someone fill in my university survey? | other |  | ok | research survey |
| gen-157 | Why can I only see my latest 90 days? | how_to_question |  | ok |  |
| gen-158 | Re: Expense category mapping | how_to_question | technical_issue | ok |  |
| gen-159 | Incorrect number of decimals on quantities | how_to_question |  | ok |  |
| gen-160 | Credit limit for customer projects | sales_inquiry |  | ok |  |
| gen-161 | Re: Annual subscription paid by former director | billing_issue |  | weak | payment confirmation for a former director |
| gen-162 | Unintended browser translation | technical_issue |  | ok |  |
| gen-163 | Change of legal entity behind Tallyo? | billing_issue |  | ok | supplier legal entity on invoice |
| gen-164 | Reports showing archived teams | how_to_question |  | ok |  |
| gen-165 | Re: Employee work schedule change mid-month | how_to_question |  | ok |  |
| gen-166 | Your support agent disclosed our information | security_report |  | weak | support agent disclosed billing data: security or complaint? |
| gen-167 | Month names in CSV file | how_to_question |  | ok |  |
| gen-168 | Request for educational licence | sales_inquiry |  | ok |  |
| gen-169 | Re: Expense reimbursement export | how_to_question |  | ok |  |
| gen-170 | Team member appears twice | account_update |  | weak | merge duplicate user profiles |
| gen-171 | Payment confirmation received in error? | billing_issue |  | ok |  |
| gen-172 | Questions about white-label deployment | sales_inquiry |  | weak | white-label: sales or partnership? |
| gen-173 | Re: Keyboard input in decimal fields | feature_request |  | ok |  |
| gen-174 | Invoice not accepted by customer procurement portal | how_to_question |  | ok |  |
| gen-175 | I have an idea | feature_request |  | ok |  |
| gen-176 | Re: Supplier balance confirmation at 31 March | billing_issue |  | ok | contradiction 296 vs 269 vs 0 EUR |
| gen-177 | Can't drag entries between days anymore | technical_issue |  | ok |  |
| gen-178 | Data export before moving to another provider | how_to_question |  | ok |  |
| gen-179 | Business features disabled despite active subscription | technical_issue |  | ok |  |
| gen-180 | Re: API deprecation announcement | how_to_question |  | ok |  |
| gen-181 | Can clients approve hours directly? | how_to_question |  | ok |  |
| gen-182 | Please direct to your facilities manager | no_action |  | ok | unsolicited offer |
| gen-183 | Negative hours in report | technical_issue |  | ok |  |
| gen-184 | Re: Non-profit subscription pricing | sales_inquiry |  | weak | non-profit pricing: unclear if customer |
| gen-185 | Invoice attachments visible to customers | how_to_question |  | ok |  |
| gen-186 | Access while travelling abroad | how_to_question |  | ok |  |
| gen-187 | Re: Custom invoice numbering prefix | how_to_question |  | ok |  |
| gen-188 | Payment processor security assessment | legal_compliance |  | ok |  |
| gen-189 | You've sent me 47 emails this morning | technical_issue |  | ok |  |
| gen-190 | Re: Reporting access following employee suspension | how_to_question |  | ok |  |
| gen-191 | Can you recommend an accountant? | other |  | ok |  |
| gen-192 | Joint marketing webinar opportunity | other |  | ok | marketing partnership |
| gen-193 | Subscription charged after complimentary period | billing_issue |  | ok |  |
| gen-194 | Re: Automatically close inactive sessions | how_to_question |  | ok |  |
| gen-195 | Wrong order of names in reports | feature_request |  | ok |  |
| gen-196 | Partial invoice payment fee | billing_issue |  | ok | contradiction 700 vs 690 vs 677.80 EUR |
| gen-197 | Re: Incorrect currency exchange date for expenses | how_to_question |  | ok |  |
| gen-198 | Notice of planned change to our email domain | account_update |  | ok | bulk email change, 4 accounts |
| gen-199 | Still waiting | other |  | weak | follow-up with no context |
| gen-200 | Project handover, advance payment and subscription questions | how_to_question | subscription_change, billing_issue | ok | contradiction 15/07 vs 15/06 |
| gen-201 | Subscription quotation for a new consultancy | sales_inquiry |  | ok |  |
| gen-202 | Please update our tax registration | account_update |  | ok | new VAT number |
| gen-203 | Re: Final approval of commercial proposal | sales_inquiry |  | ok | order form after approved proposal |
| gen-204 | Three-year total cost | sales_inquiry |  | ok |  |
| gen-205 | Refund to replacement bank account | refund_request | account_update | ok | refund to a new IBAN |
| gen-206 | Interested but your competitor is cheaper | sales_inquiry |  | ok |  |
| gen-207 | Re: Supplier registration documentation | legal_compliance |  | ok | supplier registration |
| gen-208 | Invoice before payment? | sales_inquiry |  | ok | proforma before buying |
| gen-209 | Proposal for sponsored newsletter placement | no_action |  | ok | unsolicited offer |
| gen-210 | Payment instructions for accepted quotation | billing_issue | sales_inquiry | weak | payment instructions for an accepted quote |
| gen-211 | Re: Minimum contractual commitment | sales_inquiry |  | ok |  |
| gen-212 | Could you match last year's terms? | subscription_change | sales_inquiry | weak | renewal negotiation by an existing customer |
| gen-213 | VAT exemption documentation | billing_issue | legal_compliance | weak | VAT exemption before an order |
| gen-214 | Monthly price for one person | sales_inquiry |  | ok |  |
| gen-215 | Commercial approval pending technical assessment | sales_inquiry |  | ok |  |
| gen-216 | Re: Incorrect currency in sales quotation | sales_inquiry |  | ok | quote in USD instead of EUR |
| gen-217 | Offer to purchase the Tallyo business | other |  | ok | acquisition offer |
| gen-218 | Payment terms rejected by procurement | sales_inquiry |  | ok |  |
| gen-219 | Purchase confirmation for ACC-79524 | sales_inquiry |  | weak | purchase confirmation from an existing account |
| gen-220 | Our client is interested in your platform | other |  | ok | partner deal registration |
| gen-221 | Re: Commercial pilot conditions | sales_inquiry |  | ok |  |
| gen-222 | Change of invoice delivery channel | account_update |  | ok | e-invoicing channel |
| gen-223 | Annual budget exceeded by EUR 72 | sales_inquiry |  | ok |  |
| gen-224 | Software procurement framework | sales_inquiry |  | ok |  |
| gen-225 | Re: Confirmation of bank beneficiary | security_report | billing_issue | weak | beneficiary mismatch: possible invoice fraud |
| gen-226 | Licences for external auditors | how_to_question | subscription_change | weak | short-term licences for auditors |
| gen-227 | Commercial introduction - payment collection services | no_action |  | ok | unsolicited offer |
| gen-228 | Please split quotation into two cost centres | sales_inquiry |  | ok |  |
| gen-229 | Re: Early renewal incentive | subscription_change |  | ok | early renewal |
| gen-230 | Discount for paying two years upfront | sales_inquiry |  | ok |  |
| gen-231 | New bank details for supplier refunds | account_update |  | ok | new IBAN for refunds |
| gen-232 | Interested in Starter, need one specific feature | sales_inquiry |  | ok |  |
| gen-233 | Re: Quotation addressed to wrong purchasing entity | sales_inquiry |  | ok |  |
| gen-234 | Referral reward not received | billing_issue |  | ok | referral credit |
| gen-235 | Invitation to join supplier marketplace | no_action |  | ok | unsolicited offer |
| gen-236 | Quote excludes VAT? | sales_inquiry |  | ok |  |
| gen-237 | Re: Contract signature requirements | sales_inquiry | legal_compliance | weak | contract signatories |
| gen-238 | Request for acquisition campaign pricing | sales_inquiry |  | ok |  |
| gen-239 | Formal request to amend liability cap | legal_compliance |  | ok | liability cap |
| gen-240 | Can we pay using two different cards? | sales_inquiry |  | ok |  |
| gen-241 | Re: Renewal date alignment for franchisees | subscription_change |  | ok | renewal alignment, 3 accounts |
| gen-242 | Your quotation is no longer competitive | sales_inquiry |  | ok |  |
| gen-243 | Proposal for customer case study | other |  | weak | case study in exchange for a discount |
| gen-244 | Supplier payment account validation | legal_compliance |  | weak | supplier bank verification (anti-fraud) |
| gen-245 | Re: Cancellation fee calculation | cancellation | billing_issue | ok | termination fee; contradiction 5 vs 7 months, 450 vs 630 EUR |
| gen-246 | Software grant supporting documents | sales_inquiry |  | ok |  |
| gen-247 | Not ready to buy yet | sales_inquiry |  | weak | prospect closes the opportunity |
| gen-248 | Re: International group discount eligibility | subscription_change | sales_inquiry | weak | group discount for existing customers |
| gen-249 | Invoice requires our national recipient code | account_update |  | ok | Italian invoicing details |
| gen-250 | Potential distribution agreement in Poland | other |  | ok | distribution partnership |
| gen-251 | Re: Payment deposited under incorrect reference | billing_issue |  | ok |  |
| gen-252 | Any discount for switching from annual competitor contract? | sales_inquiry |  | ok |  |
| gen-253 | Commercial sponsorship request | no_action |  | ok | sponsorship request |
| gen-254 | Subscription charged to wrong department | billing_issue |  | ok |  |
| gen-255 | Re: Volume pricing calculation | sales_inquiry |  | ok |  |
| gen-256 | Please remove optional implementation package | sales_inquiry |  | ok |  |
| gen-257 | Commercial agreement for coworking members | other |  | ok | partnership |
| gen-258 | Re: Incorrect tax treatment in credit note | billing_issue |  | ok |  |
| gen-259 | Price difference between sales rep and website | sales_inquiry |  | ok |  |
| gen-260 | Request for commercial reference | other |  | weak | supplier reference for a lender |
| gen-261 | Contract amendment following business sale | legal_compliance | account_update | ok | contract assignment |
| gen-262 | Re: Sales commission payment schedule | other |  | ok | partner commission |
| gen-263 | Website advertising space available | no_action |  | ok | unsolicited offer |
| gen-264 | Do you accept purchase orders from overseas companies? | sales_inquiry |  | ok |  |
| gen-265 | Re: Commercial proposal validity expired | sales_inquiry |  | ok |  |
| gen-266 | Two subscription invoices for one accounting period | sales_inquiry |  | weak | invoice split, unclear if customer |
| gen-267 | Sale of unused licence entitlement | subscription_change | legal_compliance | weak | transfer of unused licences |
| gen-268 | Signed purchase order enclosed | sales_inquiry |  | ok |  |
| gen-269 | Re: Sales tax on implementation services | sales_inquiry |  | weak | tax treatment before purchase |
| gen-270 | Can we purchase licences without activating them? | sales_inquiry |  | ok |  |
| gen-271 | Bulk purchase of training credits | sales_inquiry |  | ok |  |
| gen-272 | Payment refund overdue by eleven days | refund_request |  | ok |  |
| gen-273 | Re: Request for additional contractual annex | legal_compliance |  | ok | contract annex |
| gen-274 | Your invoice has been approved for payment | no_action |  | ok | automated payment notice |
| gen-275 | Small agency startup discount | sales_inquiry |  | ok |  |
| gen-276 | Re: Service-level credits | billing_issue |  | ok | service credits |
| gen-277 | Direct debit amount notification missing | billing_issue | account_update | weak | direct debit notifications |
| gen-278 | Interested in a strategic technology alliance | other |  | ok | partnership |
| gen-279 | Can unused subscription credit cover consulting? | billing_issue |  | ok |  |
| gen-280 | Re: Billing anniversary correction | billing_issue |  | ok | contradiction 12/05 vs 02/06 |
| gen-281 | Commission invoice for April | other |  | ok | partner commission invoice |
| gen-282 | Can you waive the first month? | sales_inquiry |  | ok |  |
| gen-283 | Re: Price adjustment mechanism in contract | legal_compliance |  | ok | price adjustment clause |
| gen-284 | Request for supplier tax residency certificate | legal_compliance |  | ok | tax residency certificate |
| gen-285 | Affiliate advertising rules | other |  | ok | affiliate programme |
| gen-286 | Subscription billed to an inactive tax number | billing_issue | account_update | ok | invoice with old VAT number |
| gen-287 | Re: Confirmation of first-year total | sales_inquiry |  | ok | contradiction in quotation total |
| gen-288 | Marketplace vendor payout account | other |  | ok | marketplace vendor payout |
| gen-289 | Sales meeting follow-up | sales_inquiry |  | ok |  |
| gen-290 | Request for standard pricing schedule in spreadsheet format | sales_inquiry |  | ok |  |
| gen-291 | Re: Supplier onboarding rejected | legal_compliance |  | ok | contradiction between registration numbers |
| gen-292 | Minimum invoice amount | sales_inquiry |  | weak | minimum invoice amount, unclear if customer |
| gen-293 | Proposal for outsourced sales development | no_action |  | ok | unsolicited offer |
| gen-294 | Re: Final invoice for completed consultancy services | billing_issue |  | ok |  |
| gen-295 | Contract required in local language | legal_compliance |  | ok | contract language |
| gen-296 | Request for payment certificate for public funding | billing_issue |  | ok | payment certificate |
| gen-297 | Re: Optional termination insurance | sales_inquiry |  | weak | early-exit option, unclear if customer |
| gen-298 | Who owns the renewal relationship? | subscription_change |  | weak | renew directly after reseller closed |
| gen-299 | Final offer required by Friday | sales_inquiry |  | ok |  |
| gen-300 | Q3 commercial arrangements for our managed customer portfolio | subscription_change | sales_inquiry | ok | agency renewals; contradiction 2.200 vs 2.020 EUR |
