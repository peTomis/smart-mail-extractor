# Intent taxonomy review

Classification of the generated emails (`incoming-email.json`), used to test the
intent taxonomy. **Labels were assigned by Claude (Opus 5.5) and must be reviewed by
the developer**: they are input for the taxonomy decision, not ground truth.

`fit`: `ok` = clearly one intent; `weak` = ambiguous between two intents or fits
only loosely; `none` = fits no intent.

The emails were generated in two rounds of 100. The first round (gen-001–100) was
used to define the list; the second (gen-101–200) only to check it on emails the
list had not been built on.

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
| total | 177 | 23 | 0 | 35 |

| intent | gen-001–100 | gen-101–200 | total |
|---|---|---|---|
| how_to_question | 18 | 35 | 53 |
| technical_issue | 16 | 16 | 32 |
| billing_issue | 13 | 14 | 27 |
| other | 7 | 8 | 15 |
| sales_inquiry | 8 | 6 | 14 |
| no_action | 6 | 4 | 10 |
| account_update | 6 | 3 | 9 |
| legal_compliance | 5 | 4 | 9 |
| security_report | 5 | 4 | 9 |
| feature_request | 2 | 5 | 7 |
| subscription_change | 5 | 0 | 5 |
| refund_request | 4 | 0 | 4 |
| account_access | 4 | 0 | 4 |
| cancellation | 1 | 1 | 2 |

Observations:

- **The generator's distribution is not realistic.** In the second round
  `refund_request`, `account_access` and `subscription_change` never appear as the
  primary intent, while `how_to_question` reaches 35%. Frequencies say nothing about
  real traffic; rare intents need hand-written test cases.
- **Recurring weak cases that do not justify a new intent:** partnership proposals
  close to sales (gen-143 reseller, gen-172 white-label); senders whose customer
  status is unclear (gen-136, gen-184); messages that cannot be understood without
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
