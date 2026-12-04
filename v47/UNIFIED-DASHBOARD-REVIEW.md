# V47 unified dashboard candidate — 2026-12-04

Academic base: 89053297b6fc64224b8e91550e66f294c82bbba3
Finance reference: ce9caafc93c6b71a09134cea7d7de528ded03228

- Retains latest academic routes, elective/assessment safeguards, archive, login, roster and release gate.
- Reuses exact Accounting and Salary menu blocks and Admin-gated routes, reference layout, approved public asset allowlist and isolated finance implementation.
- Keeps compact academic login, installation, school identity and archive navigation.
- Reconciles both sets of regression assertions; new isolated emulator workflow only. Prior test results are not evidence this combined revision passes.
- No changes to V46, live Firebase data, Rules or billing; no production or preview deployment authorized by this branch. Finance posting and official marks publication remain subject to independent release approval. Existing separate work branches are unchanged.

## Acceptance and preview promotion
- Exact unified revision 6d26e5d56471fa290e73070d6b6f5068837b5260: all jobs passed in 47307771397; 12-topic compact sidebar fix passed at eight viewports, full academic and finance emulator browser suites passed. Synthetic data only.
- Promote the tested code unchanged to V47 development; preview workflow only is refreshed to verify actual hosted menus. Production remains blocked by existing release gates, with no finance live posting or real marks approval. The latest finance branch has four additional salary proposal-related files under independent testing (47308653379); these are not included in this tested preview promotion.

## Follow-up candidate
- Salary reference b58609d1c85102865fbb6091e5ec41d1537cf2e6 passed isolated integration run 47308653379. Four exact files update sample backup/restore of staff advance and days, and pure full-profile proposal preflight. No live persistence, posting or payment activation.
- Main integration development run 47309224782 rejected six V47-only private finance runtime paths because its explicit pre-integration allowlist did not include them. Permit only those six named paths, retain all original checks against current origin/main, and test the production boundary on this isolated candidate. Do not invoke the private runtime commands.
- Retest combined source on isolated branch; preserve ongoing main preview and existing production release blockers.
- Exact combined follow-up 65f2ff1 passed run 47309716922, including preservation against origin/main. Promote only this tested code, not later independent finance work; refresh preview with unchanged production gate.

## Persistent workspace candidate
User requested V46-style single dashboard instead of navigating away per module. Existing trusted same-origin module pages mount one at a time in a workspace frame, with persistent sidebar, Home, current link, original verification and role gates, shared activity and cleared child on logout. This is UI integration, not a rewritten SPA or production publication activation. Retain direct URLs and all independent tests; exercise actual embedded Admin/Teacher marks and Finance navigation. No live data, Rules, billing or V46 changes. Test branch only pending acceptance.
- Follow-up: first isolated run 47312901743 rejected the additional route guard because the old static count was three; require four and explicitly assert same-origin/school/role, logout cleanup, and actual embedded School Profile. Collapse duplicate child login only after its own verified work area becomes visible; suppress duplicate finance menu on screen only. Child navigation refreshes membership/duty and old iframe load events cannot clear a newer workspace. No V46 or production changes.
- 2026-12-04: integrated workspace candidate 940ad62 verified by complete workflow 47320965391 (job 145000070906), all steps successful. Actual emulator Chromium Admin Marks Entry and School Profile embedded, redundant login hidden, Home clears child; finance navigation and login, all eight viewports, two-school/four-account isolation, shared session, role-limited exam/report/logout, XLSX, watermark and third-school onboarding passed. Promote exact code to V47 development and refresh isolated preview only. Actual live school acceptance and production gates remain independent. No real marks, finance writes, V46 or billing changes.
- Quiet module login candidate: prevent first-paint Connect/Login flash by hiding and disabling the entire embedded iframe until its own verified work area is exposed; cover academic, archive, primary and finance readiness. A 30-second failure shows a concise parent retry notice without asking for module credentials. Direct standalone login and Firebase verification remain intact. Delay School Profile navigation deterministically in Chromium to test first paint. Isolated test only.
- 2026-12-04: quiet module login candidate ea877e6 passed all unified checks in run 47323388741, job 145008279641. Deterministically delayed School Profile document remains hidden/inert with parent loading message before child verification; verified workspace appears after authorization, redundant password hidden. Finance, two-school/four-account synthetic Chromium, role checks, reports and logout pass. Promote exact tested application code and refresh isolated preview only. No production release, real marks or V46 changes.
