## Unrestricted submissions - 1 December 2026

Applications may be submitted at any time. The former intake schedule, pause and closure settings do not restrict submissions. Eligibility, evidence and one-application-per-role rules still apply.

## Multiple role applications - 21 November 2026

Applicants may submit one application per role across the sixteen opportunities. Keep one editable draft at a time. Every submitted application retains its own reference, immutable answers, enrollment document, status and history. Withdrawing closes only that role's application and does not allow another submission to the same role. Other roles remain available. The application portal has a left application switcher on desktop and a horizontal list above the selected receipt on phones. This owner decision supersedes the earlier one-application-per-account limit.

## Unified application - 17 November 2026

This decision supersedes earlier standalone deployment and combined-preview instructions. The main site and recruitment now share one root package, build and runtime. Main routes retain their URLs; recruitment pages and APIs live under `/recruitment`. Supporting code, tests and historical migrations are in `src/recruitment`; private assets are served from `public/recruitment`.

The unified deployment uses two Supabase projects. Skillbuilder uses its existing project and `/auth/callback`. Recruitment uses project `xndpudtctuqxnbkhhmre` and `/recruitment/auth/callback` with its own session, staff grants, and administrator MFA.

Separate root layouts preserve the two designs. Moving between areas loads a new document. Recruitment email remains disabled without private credentials. Skillbuilder member removal preserves the account in the main Auth project.

# Alpha Recruitment

## Recruitment administration

System Admins enter through Staff sign-in and complete authenticator verification before opening Overview. The workspace separates Applications, Intake, Staff accounts, Organization members and Security activity. Organization Heads sign in through Staff and review their assignments in the evaluator workspace. Existing member invitations and membership IDs remain available through Organization members.

## Draft and enrollment recovery - 16 November 2026

Draft failures preserve entered answers and distinguish an explicit website-origin rejection from an unconfirmed write. Confirmed enrollment documents remain visible if a replacement fails; delayed document lookups cannot undo a successful upload. Switching accounts clears the previous account's upload state. The combined development preview uses http://127.0.0.1:4300 as its canonical origin and redirects document visits from local hostname aliases there before authentication or editing. Standalone deployment and application requirements remain unchanged.

## Focused role-details modal - 14 November 2026

The owner approved a glossy track-colored role header above a light details/application body. Show one role identity, existing description/eligibility and preparation, followed by the appropriate sign-in, consent, continuation, receipt, membership, staff or recovery action. This supersedes the older split navy-description/white-action modal. Application rules and destinations remain unchanged.

## Uniform main-site header - 14 November 2026

The owner approved applying the main website header presentation and behavior across every recruitment route, including applicant, membership and staff workspaces. Preserve recruitment-owned destinations and permissions; signed-in desktop actions use an account dropdown. This supersedes the opaque stationary recruitment masthead and abbreviated mobile branding.

## Opportunity directory controls - 21 November 2026

The owner requested vacancy sorting beside search, defaulting to Any with a highest-to-lowest option based on remaining places. Results are grouped in independently collapsible Core Team and Committee sections, initially expanded. Search and filters restrict the groups; sorting applies within each track. Omit the visible page title and aggregate opportunity count while retaining an accessible “Opportunities” heading. The top application action says Continue Application for an applicant with a saved draft or submission, and Available Applications for signed-out visitors or a verified applicant without either. It opens the existing application workspace; staff, members, and uncertain account states do not see it. Use the roles wolf without a tile background, at a larger size. Beginner guidance, recruitment dates and expanded application instructions sit in a quiet left sidebar, while track filters sit with results. The directory reuses the landing footer. Catalog identities, eligibility and application access continue through existing flows.

## Compact opportunity browsing - 14 November 2026

The owner approved glossy, richly colored track cards for /opportunities: compact role identity and availability, with full descriptions in the existing modal. The whole card opens that role, preserving track/search context and the existing Google/consent/application flow.

## Events navigation - 14 November 2026

Events navigation returns to the homepage Events section (/#events) from both applications. Individual event-card behavior and direct access to the existing /events page remain available.


## Accepted QA revision - 14 November 2026

The approved recruitment flow has Core Team and Committee tracks with sixteen opportunities and unchanged eligibility/capacities. Reuse the four-step, consented, enrollment/resume-required application, one application per account, one assigned reviewer and administrator publication. Public entry uses /opportunities with category handoff, search, role dialogs and Google/consent before draft creation. The two main-site joining cards reuse existing benefits. Weekly availability means recurring weekdays without Calendar access. Membership IDs remain explicitly issued by staff and invitations remain available. The 16 November track-removal decision supersedes the original QA expansion.


## Membership invitations and layout recovery — 10 November 2026

Existing members can be invited by Google email before first sign-in. System Admins save a pending invitation, then explicitly send its email or share the Membership ID page. The verified invited account accepts before a new ID is issued. Existing active records retain their IDs and need no new application or repeated acceptance. Membership/invitation entry takes priority over a draft; a previously submitted application remains readable. ID Finder stays private to the signed-in member.


## Standalone recruitment delivery — 10 November 2026

The latest owner instruction limits main-site integration to Apply now links. Deploy recruitment separately at https://aws-alpha-recruitment.vercel.app; preserve the main website and local combined preview. This supersedes the intermediate plan to add production proxy routing.


## Existing members and one Alpha source repository — 9 November 2026

The owner clarified that recruitment and the main website are both Alpha main-site work. Maintain recruitment under `apps/recruitment` in the existing organization main-site repository, with separate locked dependencies and the existing `/recruitment` route integration. No second organization repository, deployment or automatic merge is part of this delivery.

System Admins have a visible **Add existing member** action. An existing member signs in once with their verified Google account before the admin records their email, name, position, joining date and private reason. No recruitment application is required for an existing member who has none. Existing applicant acceptance rules remain. Staff can separately update or revoke a membership; the member still owns their portrait/name and staff alone control position/date/access.

## Text-only department sequence — 9 November 2026

The owner removed photos from the opportunity catalog and wants the next department to appear with scrolling. Present one navy/orange text card per department in successive reading intervals. Clicking it retains the existing role comparison popup and exact Apply actions. This supersedes the photo-left/copy-right presentation below; other page imagery and form requirements remain unchanged.

## Department browsing and scroll-led split cards — 9 November 2026

The latest clarification groups opportunities by Finance, Operations and the other departments. Each department opens one popup containing its Core Team/Committee roles and role-specific Apply actions. Existing track filters limit which departments/roles are shown. SkillBuilders retains its three specializations, and departments without Core Team vacancies do not invent one. Desktop department stories place their photo left and text right, with scroll-linked movement that reverses with scrolling; phones stack the same content. This supersedes the individual sixteen-card presentation below. Scenarios remain only inside the form.

## Compact position cards and form-only scenarios — 9 November 2026

The latest owner request removes the role scenario from the public opportunity popup. Show responsibilities, eligibility, preparation and the existing role-specific Apply action there; the scenario remains required inside the application form. Public guidance must no longer tell applicants to preview the question in the popup. Present each of the sixteen opportunities as an individual compact photo card, inspired by the supplied video’s floating labels, rounded image surface and restrained perspective motion. Preserve Alpha branding, track filters, eligibility and exact role handoff.

## Enrollment, staff communication and membership — 9 November 2026

The owner explicitly expanded scope beyond the earlier link-only/manual-email release. Applicants must certify current university enrollment and upload their current registration form (COR) or official enrollment certificate showing their name, institution and current term. Resume links remain required; portfolios remain optional. The private document is mandatory at submission, reviewed by authorized staff and locked to the immutable application. An upload does not itself establish that the institution verified enrollment.

Reuse the existing two staff roles as **System Admin** (internal administrator) and **Organization Head** (internal evaluator). Admins retain MFA, role assignment/revocation, current recommendation requirements, capacity and decision publication. Heads access only their current assigned applications, review enrollment proof and prepare applicant emails. Applicant status changes create private in-app notifications. Explicitly confirmed interview invitations include an HTTPS Calendly link; acceptance/rejection emails must match the published outcome. The selected sender is awslc.alpha@gmail.com. Sending stays disabled until its private server credentials are configured; a transport acknowledgement is distinct from arrival in an inbox.

Publishing an Accepted decision issues a Membership ID if the applicant does not already have one. The card starts with the accepted role and the Philippine date of publication. System Admins can still manage cards and issue them to verified existing members. Members fill their name and upload a portrait, then download an Alpha-branded PNG ID featuring Alphy. Lookup is restricted to the signed-in account's own membership, not a public directory. Staff control position, joining date and revocation. Application outcomes moving away from Accepted revoke linked memberships; reactivation is explicit.

The navigation uses About, Events, Team, Connect and Skillbuilders. Applicants see Apply now while anonymous, then My application and Sign out after authentication. Staff retain role-specific tools. Membership is reached from My application. Preserve the homepage event camera and all other site sections. Existing free plans remain; there is no paid provider, billing activation or automatic upgrade. Storage and sending have bounded limits; operational capacity remains unverified.

## Application workspace reference — 9 November 2026

The owner's latest form reference uses a spacious white workspace, a left-hand step list and grouped fields, placed above Alpha's moving gradient. The sidebar scrolls naturally with the form. Phones use a compact stepper above the fields. Google entry and processing consent retain their existing presentation and gates. The four steps, role scenario, eligibility, save/resume and submission requirements remain unchanged.

## Discover and answer the role scenario — 6 November 2026

Applicants can filter the public catalog by track, compare departments and preview the same role question they will answer in the application. How to apply explains the actual sequence from role selection and Google sign-in to consent, editing, submission and tracking. Your story visibly labels the scenario as the third required response and links straight to it. The three required responses, per-response limits, eligibility and existing draft behavior remain in force.

## Application opportunity continuity — 6 November 2026

Choosing a role on Opportunities carries that choice into Google sign-in, sign-in recovery and consent. A new draft keeps the role while the applicant completes their academic details. The existing eligibility rules still apply before the applicant can proceed past Opportunity or submit. Opening another role link with a saved draft offers a choice to keep the draft or switch roles; switching retains previous answers for review.

## Previous recruitment behavior and streamlined identity — 5 November 2026

The owner requested the existing live recruitment logic and removal of the repeated chapter/RTU label above the application headline. Keep the masthead identity; omit the redundant body label in entry and editor. The previous live site was read-only inspected: opportunities lead to Google entry, while the downloaded source retains verified consent, saved drafts, four sections, immutable submission and application status. No auth or domain behavior is changed. The main-site Events history is being enriched independently from public organizer sources.


## Alpha-first application direction — 5 November 2026

The latest owner correction restores Alpha’s signature identity as the primary reference. Apply combines the earlier compact task card and orange/violet wave background with an editorial Your next chapter / starts here headline in existing Geist/Urban Starblues. Public orientation is a quiet four-part roadmap beside the card; it does not include a pretend Privacy stage. Privacy guidance remains before Google sign-in and real processing consent remains before draft creation. The authenticated editor has a compact Alpha heading and numbered, labeled progress. Main-site hero and desktop/mobile navigation use Apply now to link directly to /apply, while Team retains its existing people destination. This supersedes the centered PUP-like Join banner and circular journey layout below.


## Chapter navigation and application welcome — 5 November 2026

The owner requested Home/About Us/Events/FAQs navigation connected to the main Alpha site and application content inspired by the PUP Manila reference, with RTU branding. The shared menu now links Home and About Us to the official main website, Events to its events page and FAQs to recruitment's own FAQ. My application/Apply now remain for applicants; existing role-specific staff destinations and sign-out guards remain. The main-site source adds a direct Apply navigation item and a Start your application action targeting this portal's `/apply` route.

Apply now introduces AWS SBG Alpha and Rizal Technological University above its access/preparation and editor surfaces. A public journey overview presents Privacy followed by the four editable form stages. Readable privacy guidance explains that Google sign-in creates an authentication account and recruitment processing consent precedes draft creation. Editor progress uses labeled icon stages while preserving the actual four-stage flow, prior-step navigation and existing field requirements. No PUP branding, membership/SBD/ID-finder functionality, new personal fields or new consent purpose is introduced.

## Alpha main-site visual continuity — 5 November 2026

The owner requested the same UI language as Alpha's main website and more immersive cards. Public Home now uses a centered chapter logo, oversized Geist headline, orange Urban Starblues accent, existing dark gradient, white primary action and outlined continuation action. This supersedes the earlier left-aligned particle phrase and two-column preparation hero. The requirements checklist remains public and now has its own preparation section, linked directly from the hero.

Core Team and Committee use raised navy cards with sculpted orange icons, layered edges and bounded pointer tilt. The preparation card uses a white reading surface and offset backing sheet. Hover motion is decorative: keyboard, touch, reduced-motion and no-JavaScript views retain every requirement and action. Hero and track introduction scroll normally; the existing desktop department catalog remains. No application, eligibility, privacy, account or staff behavior changes.

## Latest public recruitment entry direction — 5 November 2026

The owner requested PUP-inspired preparation and decision clarity connected to Alpha's main website. Home now pairs the existing Alpha headline/gradient with a public preparation checklist, an immediate Find my track action, and a Continue application route. This supersedes the earlier removal of hero actions and full-width headline sizing. The checklist explains existing academic/availability fields, three answers capped at 150 words, the required HTTPS resume link, optional portfolio, Google sign-in and linked privacy notice; it collects nothing and creates no draft. Track exploration filters the existing catalog before authentication; choosing an opportunity still passes its approved ID into Apply. Alpha home remains available through the shared navigation and footer. The related main-site change links its recruitment entry points to this portal.

Preserve the preloader, particle headline, decorative gradient, opportunity dialogs and wide-screen catalog motion. On phones the taller preparation-first hero scrolls normally so all guidance is reachable. No eligibility, consent, intake, account, staff, storage, API or submission rule changes are included. The original PRD's optional-resume/two-reviewer proposals do not replace the current approved process.

## Purpose and current state

Alpha Recruitment serves student applicants, assigned evaluators and administrators for AWS Student Builder Group Alpha. The release covers one **1–30 November 2026 cycle, Philippine time**, two tracks and sixteen opportunities.

Recruitment workflows, intake controls, CSV export and CI are implemented; evidence and unfinished checks belong in the [progress tracker](progress-tracker.md). The versioned simplified form is now installed on the verified hosted project, with rollback-only SQL contract and data-preservation checks; real-provider/device verification remains separate. Implementation is not proof of production readiness. The **27 October full reset** removed all prior accounts, administrator/MFA setup and recruitment records while preserving schema/configuration. A nominated Google identity was subsequently bootstrapped as administrator, and the owner later reported that the overall manual testing flow worked. This is an owner-reported baseline before the workspace redesign, not independent verification of every scenario. Do not assume old test records still exist.

The owner deferred backup activation and retention/finalization automation to focus on testing existing flows and preparing deployment. Prepared backup tooling remains disabled. No deployment has started.

For development testing, the owner authorized an early intake opening on 28 October. It remains in place until the owner requests restoration, subject to the existing November 30 deadline. The official November 1–30 recruitment dates and public copy are unchanged; the captured original settings and current testing state belong in the progress tracker.

## Goals

- Help students find eligible opportunities, apply once per role and follow each application status.
- Give one assigned evaluator a private recommendation workflow and administrators a clear publication workflow.
- Enforce identity, ownership, permissions, immutable submissions, safe retries and capacity on the server.
- Use free service tiers, subject to eligibility and measured capacity. The target is 1,000 applications, 100 concurrent applicants and 20 concurrent staff; it remains unverified under real load.

## Applicant flow

1. Explore opportunities, eligibility and application guidance.
2. Sign in with Google. The verified email is read-only; give recruitment processing consent before creating a draft.
3. Complete the profile, select one eligible opportunity and provide an availability date range selected from today onward, with daily hours between 7 AM and 10 PM in Philippine time and three short written answers (motivation/contribution, collaboration and the role scenario), each nonblank and at most 150 words. New submissions require a view-only HTTPS resume link; portfolio links remain optional.
4. Save incomplete work and return later. Drafts remain editable outside intake and during pauses. Save errors/conflicts preserve local answers and offer explicit recovery.
5. Review and submit the acknowledged draft revision while intake accepts submissions. Submission creates one reference, immutable submitted answers and public history.
6. View status/history in the portal or withdraw. Withdrawal is final for that role and retains its reference/history; other roles remain available.

**Eligibility:** Core Team accepts enrolled first- and second-year undergraduates. Committee accepts enrolled students across university year and program levels. Both tracks accept students from any university. Preserve the approved catalog, questions, field limits and capacities; [catalog.ts](../lib/catalog.ts) is their code source. Core Team has six vacancies; Committee has ten opportunities, including SkillBuilders and BuildHer+.

Each applicant can submit **one application per role across the sixteen opportunities**. Current and former staff use a separate Google account if they apply. Ordinary staff suspension/revocation does not convert a staff account into an applicant.

## Evaluation and decisions

- An administrator assigns one or more active evaluators or administrators; the application becomes **Under Review**. Assignments may include a reason; removal requires a private reason.
- The evaluator explicitly saves **Accepted**, **Waitlisted** or **Not Selected**, with optional private notes up to 5,000 Unicode code points. Each reviewer saves a separate recommendation; there is no numerical scoring.
- Reassignment starts a fresh generation, including a return to an earlier evaluator. Each current assignment needs its own saved review. The new evaluator can read each earlier assignment's latest saved review; full revisions and assignment reasons remain administrator-only.
- An administrator independently chooses, confirms and publishes an outcome. There is no saved-proposal stage. A saved recommendation from every current assignee is required and remains valid if its evaluator later loses staff access. Publication is independent of intake.
- Acceptance cannot exceed capacity. Publication freezes reviews/assignments. Active current evaluators retain read-only published access; withdrawal removes their access.
- Amendments require a private reason, preserve history and recheck capacity without reopening evaluation. Accepted withdrawal or a change away from Accepted releases a place; nobody is promoted automatically.

Public statuses are **Draft, Submitted, Under Review, Accepted, Waitlisted, Not Selected and Withdrawn**. Applicants never receive evaluator identities, recommendations, notes, private reasons or administrative audit data.

## Administrator tools

### Staff management

Staff sign in with Google and hold one administrator or evaluator role. Administrator access requires authenticator-app MFA. Every active MFA-verified administrator can grant existing verified accounts access, change roles, suspend/reactivate, revoke and explicitly restore access. Changes require a reason, confirmation and private history. Ordinary application commands block self-changes and removal of the last active administrator.

The project owner handles first-admin bootstrap and lost-authenticator recovery outside the app. QR enrollment has a manual-key fallback; displaying a QR or enrolling a factor alone never grants access. See [owner setup and recovery](architecture.md#owner-setup-and-recovery).

### Queue and export

Administrators search submitted applications by name/email/reference and filter status, track, opportunity, assignment and current-review state. Apply/Clear explicitly reset pagination. Counts follow every applied filter across all matching pages; Withdrawn is included by default and drafts are excluded.

CSV exports use **applied** filters across all matching pages. Clear filters to export all submitted applications. A fixed layout includes applicant/profile data, version-appropriate written answers, public state/times, consent choices and form version. Evidence links, drafts and private review/audit data are excluded. Files are generated on demand, bounded to 64 MiB and not retained by the app. See the [CSV contract](architecture.md#csv-export-contract).

### Intake

Administrators can pause, resume or **permanently close** intake with a private reason. Resume respects the fixed opening/deadline; after the deadline only Close remains. Close cannot be reversed through the app. Controls do not change dates/finalization or prevent draft saving, evaluation, decisions or withdrawal.

## Scope and enduring decisions

The latest approved process redesign extends Apply's near-black waves, white surfaces, navy text, orange actions and compact field feedback to all six other recruitment routes. Keep the shared navbar and omit their utility footers. My application prioritizes status and the next action; Staff uses dark anonymous entry and white MFA/access cards; staff workspaces preserve desktop split/mobile detail layouts; Intake prioritizes availability, changes and history. Optional help is disclosed; required instructions, consequences and exact recovery stay visible. This changes presentation and field-error focus, not permissions, recruitment requirements or business workflows. Detailed current direction is in UI direction; dated earlier presentation decisions below are superseded where inconsistent.

Preserve Alpha branding, white working surfaces and dark anonymous entry and unchanged public Home/Privacy, responsive layouts, accessible forms/dialogs and reduced-motion-aware interactions. Follow [UI direction](ui-direction.md) and the [manual testing flow](manual-testing-flow.md).

The approved visual redesign covers seven recruitment routes with shared landing navigation and no process footer. Public Home opens with a timed Alpha preloader: an orange line fills on a navy panel, then the panel and its counter-moving inner layer lift away. Its line is presentation, not measured network progress. Once the preloader is gone, the moving hero background appears alone briefly before a GSAP timeline introduces the navbar, headline lines, supporting copy and scroll cue in order at roughly 700-millisecond intervals. The handoff takes inspiration from the owner-supplied Custo reference without copying that site's layout. The later Home hero direction uses a left-aligned layout with cursor-responsive white headline letters and a separate orange ParticleText phrase, with the moving blurred orange/pink/violet background from Alpha's main site. Its complete supporting sentence uses readable 16px text on phones and wraps naturally, superseding the earlier exact two-line phone requirement. On the first scroll handoff, the white recruitment introduction rises over the pinned hero while the hero text stays fixed and only the decorative gradient softens. After the introduction reaches the viewport top on wide screens, it becomes the stable background layer while its centered content scales inward and the rounded gray `Open opportunities` catalog rises over it. The catalog then pins and advances through the eight department groups beside one persistent, directly scroll-scrubbed orbit. Its department subjects move continuously in real time and retrace the same path when scrolling backward. At each index boundary the previous orange subject smoothly fades and contracts into a dark node before the next subject expands and fades into its orange label. The orbit has no buttons or whole-composition transitions. The catalog heading, segmented department control and every department panel travel continuously upward with scroll: the opening controls clear first, each department rises through its reading interval and fades above, and the next enters from below. Existing introduction, catalog and department text children add a separate short upward opacity reveal in semantic DOM order at the measured lower-viewport trigger points; this text-only layer neither adds content nor replaces the catalog, panel or orbit timelines, and reverse scrolling retraces it. Long department names use a smaller balanced display size, while compact opportunity rows retain every name, track and details CTA inside the readable interval. Reverse scrolling retraces the vertical movement without affecting the orbit. Each named opportunity keeps its details-dialog CTA beneath its text on the left. Mobile, reduced-motion and no-JavaScript views keep the departments in ordinary document flow. Home's adaptive navbar overlays the full-viewport hero, hides after only minimal downward travel without reserving a blank header band, returns with a restrained spring on upward scroll, and switches between dark and light treatments with the topmost section beneath it. Every route now shares the landing navbar's appearance, adaptive colors, mobile menu and hide-and-spring-return behavior. Home keeps its hero overlay; content pages keep the row in document flow and role-aware links remain consistent across pages. The owner removed the two hero CTA buttons; application navigation remains in the masthead and Home sections. The [testing checklist](checklist.md) links the tester walkthrough and owner review; implementation evidence stays in the tracker. Product rules and the Privacy reading layout stay unchanged.

- One fixed cycle keeps workflow and capacity understandable; there is no cycle editor/history browser.
- Separate applicant/staff identities prevent role changes from exposing applicant work. Owner-assisted MFA recovery avoids a public privilege-reset path.
- Immutable submission and versioned, actor-bound retries protect acknowledged answers. Unknown acknowledgements require reconciliation or exact retry, not an invented success/failure.
- One evaluator recommends and an administrator publishes, avoiding scoring/ranking, review aggregation and proposal-management features.
- Evidence stays links, not files; new submissions require a resume link and portfolios remain optional; emails stay manual. The app does not fetch, scan or embed evidence or claim to send notifications.

The latest `/apply` direction uses a minimal dark translucent promotional sign-in card over slow Alpha orange/violet waves, then white preparation/editor cards with navy text and lightly tinted fields over near-black waves. Normal entry shows only “Build with Alpha.”, “Apply to join our student builder community.”, Continue with Google; compact preparation and processing consent follow sign-in; dates and supporting guidance sit in a collapsed Application details disclosure below Start application. The shared navbar remains, with no secondary toolbar, global footer or repeated Privacy/Contact row. Privacy stays linked in processing consent and no-JavaScript help; Home and other route footers retain privacy/contact access. The four steps remain About you, Opportunity, Your story and Review & submit; progress is inside the card and Save & exit stays beside navigation in a normal-flow action row inside the white card, after the form. Explicit intake refresh confirms success with quiet status text; focus refresh stays silent and actual errors retain recovery. Preserve every field, eligibility/consent rule, three-answer limit, scenario review, draft upgrade, immutable legacy record and exact save/submission recovery contract. Apply validation stays beside fields without a repeated summary: blocked navigation/submission focuses the first invalid control in DOM order on the earliest affected step, revealing optional details when needed. Generic failures retain one compact recovery message. Other routes keep their shared feedback presentation. [UI direction](ui-direction.md#application-form--apply) owns detailed presentation.

Out of scope: additional cycles; uploads/PDF scanning; automated email/Gmail integration; numerical/weighted scoring; multiple simultaneous evaluators; interviews, shortlisting or correction requests; resubmission; saved proposals/message previews; configuration editors; staff profiles; automatic invitations; advanced reporting dashboards.

## Acceptance and deferred operations

Verify consented draft persistence/isolation/conflicts, eligibility, one-time submission/retries, immutable portal/history, evaluator assignment/revision/access loss, recommendation-gated decisions, capacity, amendments and withdrawal. Verify CSV privacy/formula handling, intake enforcement, mobile/keyboard use and recovery feedback. Keep provider, spreadsheet, deployed-streaming and multi-connection/load evidence distinct from synthetic checks.

Operational automation is **deferred**, not active. Future targets remain encrypted off-site backups retained 35 days, inactive-draft deletion 30 days after intake closes and submitted-data deletion 180 days after recruitment finalization. Recovery must reapply recorded deletions. Staff-controlled downloaded CSV copies need manual retention. Implementing/activating these targets requires a separate verified unit; do not describe them as operational or make their setup the next automatic task.

The latest owner direction removes redundant recruitment page-title banners, including the Apply editor title strip. Keep accessible page headings, status/reference information and functional access explanations within content; preserve the shared navbar, Home hero and Apply welcome.

Application flow refinements: the reference section explains each current status and confirms server-acknowledged submission; Review warns that answers/URLs lock and withdrawal prevents reapplication to that role. Administrator Unassigned, Awaiting recommendation and Ready for decision shortcuts preserve applied search/track/opportunity and reuse existing guards/filters. Evaluators can explicitly open the next unreviewed active assignment in the current search, using paginated reads and access rechecks; failures retain the current record. No new API, permission, notification or schema contract.

## Membership showcase - 14 November 2026

The Membership ID page shows issued IDs in a white workspace with account-only lookup, the branded card preview and the portrait form. Sign-in, invitation and missing-ID states keep the Alphy-led entry screen.

## Recruitment document intro - 14 November 2026

Recruitment shares the main site's mascot loading intro across all recruitment routes. It replays on each full document load, including refresh and auth returns. Internal client navigation, filters and form steps keep the intro dismissed. The main site's homepage also replays it on every full load before its opening sequence. Other main-site routes play it once per tab.

## Centered Apply step cards - 15 November 2026

Apply now uses the owner-selected centered step-card presentation across its editor, consent/start, loading and recovery states. The four stages and every existing applicant requirement, account guard, route destination and submission rule remain unchanged. The receipt/status page is outside this redesign.

The owner's subsequent desktop refinement places progress vertically beside the editor at widths of at least 1024px and keeps it visible below the header on windows at least 768px tall. Narrow layouts retain top progress; short windows scroll normally. Consent/start and other entry states retain the centered single-card layout.

The later clarification expands the progress control itself across the visible desktop sidebar: larger connected step sections share its height, the application label/Draft badge sits above them, and the step count sits at the bottom. Existing applicant requirements, navigation permissions and mobile presentation remain.
