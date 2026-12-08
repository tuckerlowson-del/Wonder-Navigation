# NovaNav Proprietary Licensing & Compliance Handoff for Toqi

**Project:** NovaNav  
**Brand owner:** Novera Technologies  
**Repository:** `tuckerlowson-del/Wonder-Navigation`  
**Target branch:** `novanav/full-99-feature-update`  
**Decision:** Proprietary / closed-source licensing for original NovaNav intellectual property.

## Mission

Prepare NovaNav for a properly documented proprietary software release. Do not treat this as simply adding a copyright line. First audit the complete repository and shipped Android application, identify who owns each component, verify every third-party licence and service term, resolve conflicts, and produce accurate notices and release documentation.

**Important:** This handoff is an engineering and compliance task list, not a legal opinion. Do not claim that the project is legally cleared or that Novera Technologies owns material unless that ownership is evidenced. Have a parent/guardian and a qualified South African IP/software lawyer review the final proprietary terms and ownership arrangements before public or commercial distribution.

## 1. Preserve project identity and scope

- Keep the app name **NovaNav**, parent brand **Novera Technologies**, Android application ID `com.wonder.navigation`, and existing package/build configuration unchanged.
- Work only in `tuckerlowson-del/Wonder-Navigation` and the specified branch unless the repository owner separately authorises another scope.
- Do not change repository visibility, create/delete repositories, alter account settings, change collaborators, rotate credentials, or modify unrelated repositories.
- Do not merge PRs, publish a production release, or make legal ownership declarations on behalf of the owner.
- Do not change app functionality, map providers, dependencies, or build architecture merely to make a licence scan pass.
- Preserve existing work and make focused, reviewable commits. Do not rewrite history.

## 2. Establish ownership before writing legal claims

Inspect Git history, contributors, pull requests, contribution records, generated files, copied snippets, templates, and all bundled assets.

Create an ownership register that classifies each material item as:
- Original work created by the project owner;
- Work created by a contributor (record the contributor and any assignment/licence evidence);
- Third-party open-source component;
- Third-party commercial/proprietary component;
- Public/open data or externally hosted service;
- Generated or AI-assisted material whose applicable terms still need verification;
- Unknown / unresolved.

Do not assume that repository ownership, GitHub account access, or a commit automatically transfers copyright. Flag any contribution for which the project lacks clear permission or ownership evidence. Do not remove authorship notices or rewrite contributor history.

If the owner is not legally able to grant rights to Novera Technologies, or the company/entity's legal status and ownership are unclear, flag this for adult/legal review rather than inventing an entity, date, registration number, or assignment.

## 3. Full third-party licence and terms audit

Inspect the entire source tree and the actual Android build inputs, not just the root package manifest. Include at least:

- Gradle files, Android plugins, Kotlin/Java dependencies, Maven artifacts and transitive dependencies;
- npm/pnpm/yarn manifests, lockfiles, bundled JavaScript packages and transitive dependencies;
- MapLibre GL JS and any native/web map components;
- OSRM, Nominatim, Overpass, Photon or any geocoding/routing/search integrations actually present;
- Map tile styles, tile servers, map data, geocoding data, routing data and provider APIs;
- Cloudflare Worker, D1 and other server-side dependencies and service terms;
- Fonts, icon sets, logos, illustrations, photos, sound effects, music and video;
- Code snippets, templates, copied examples, SDKs and generated assets;
- Any SDK or service included in the APK but not obvious from the source tree.

For every item, record:
1. Name and exact version/revision;
2. Where it is used and whether it ships in the APK, website or backend;
3. Licence identifier and authoritative licence URL/text;
4. Required copyright and attribution wording;
5. Source-offer, notice, patent, trademark, share-alike or other obligations;
6. Relevant API, hosting, data-use and redistribution terms (these may be separate from the software licence);
7. Compatibility with a proprietary NovaNav application;
8. Evidence/source checked and audit date;
9. Status: CLEAR, ACTION REQUIRED, or BLOCKED.

Do not infer a licence from a package name, README badge, repository visibility, or a search snippet. Verify the exact version actually used. Check transitive dependencies too. If terms are missing, ambiguous, changed, or unavailable, mark the item unresolved and do not silently approve it.

### Map and data provider checks

Specifically verify the current production configuration and actual use of each map tile, style, geocoding, routing and community-data provider. Do not assume that a library's software licence grants rights to map tiles or geographic datasets. Confirm provider terms, attribution placement, caching/offline restrictions, rate limits, API-key rules, and commercial-use requirements.

If OpenStreetMap data is used, verify the applicable ODbL obligations and required attribution for the exact use. Keep data licensing distinct from the licence for NovaNav's original source code. Verify Nominatim and Overpass usage policies separately from any client-library licences. Verify the terms of the actual tile provider(s) in the app; do not guess based on a previous configuration.

## 4. Resolve compatibility issues before release

- Identify any component whose terms are incompatible with the intended proprietary distribution or whose obligations cannot currently be met.
- Pay particular attention to copyleft/share-alike, source-disclosure, network-use, attribution, notice-retention, patent, and redistribution requirements.
- Do not delete or conceal required notices, copyright headers, attribution, or licence texts.
- Do not replace a dependency or asset without checking technical compatibility, provider terms, functionality, and regression tests.
- For a blocked item, present the exact component, version, location, relevant obligation, evidence, and safe resolution options. Wait for owner approval before replacing it.
- Do not describe a dependency as “free for commercial use” unless the exact terms support that conclusion.

## 5. Prepare the proprietary licence materials

After the audit and ownership review, prepare a proposed root-level `LICENSE` file for the original NovaNav-owned material. It should clearly communicate that the original NovaNav code and original project assets are proprietary and that no general permission is granted to copy, modify, redistribute, sublicense, or commercially exploit them without written permission from the rights holder.

Use the rights-holder name only after ownership has been verified. Do not invent a company registration, postal address, legal contact, or effective date. Do not copy an unrelated commercial EULA or present an AI-written custom licence as lawyer-approved.

Also prepare:
- `THIRD_PARTY_NOTICES.md`: complete, accurate third-party notices and required licence texts/links;
- `docs/LICENSING_AUDIT.md`: the component-by-component audit, evidence, unresolved items and remediation;
- `docs/OWNERSHIP_REGISTER.md`: original/contributor/third-party ownership register, avoiding unnecessary personal data;
- A concise README licensing section distinguishing proprietary NovaNav material from third-party components and data.

Clearly state that third-party components remain governed by their own licences and service terms. The proprietary notice must not purport to override those terms. Include a trademark reservation for NovaNav/Novera branding only if ownership has been checked; do not imply that the software licence grants trademark rights.

The proposed legal wording must be labelled **DRAFT — REQUIRES LEGAL REVIEW** until approved by the rights holder with qualified legal advice. Do not claim that a custom licence is “perfect”, legally enforceable in every country, or a substitute for a lawyer.

## 6. App and distribution compliance

- Ensure required third-party notices are included in the source distribution and, where required, accessible from within the Android app (for example, a clearly labelled “Open-source licences and attributions” screen).
- Keep map/data attribution visible where provider terms require it; do not hide it behind an unrelated menu if the terms require on-map attribution.
- Ensure APK, website, release notes and README do not falsely claim that every component is owned by Novera Technologies.
- Check that branding, screenshots, advert music, images and video assets have documented rights for the intended distribution.
- Do not include API secrets, private tokens, personal information or private keys in notices or audit reports.
- If the GitHub repository remains public, explain that proprietary licensing does not make the source private. GitHub's terms allow users to view and fork public repositories on GitHub. Ask the owner before changing visibility; do not make that change yourself.

## 7. Automated checks and evidence

Add repeatable licence inventory/scanning to CI where technically suitable. Prefer generating an SBOM (SPDX or CycloneDX) for the actual shipped build and retaining the scan output as a CI artifact. Configure the scanner transparently; document exclusions and manually review every exclusion.

CI should fail or clearly flag:
- Dependencies with unknown or unreviewed licences;
- Newly introduced dependencies without an audit record;
- Missing required third-party notice files;
- Missing attribution assets or notices that the project has committed to include.

Do not make CI pass by suppressing findings, fabricating licence metadata, or marking unknown items as approved. Include exact commands, tool versions, report paths and scan date so another developer can reproduce the results.

Run the existing project checks and Android build after changes. Confirm the notices are actually packaged in the APK. Report the exact CI run and result. Do not claim physical-device validation unless it was performed.

## 8. Required final report to the owner

Before calling licensing complete, provide:
1. Summary of files added/changed and commit SHA;
2. Ownership questions that remain unresolved;
3. Full dependency/data/service licence inventory and SBOM location;
4. Every BLOCKED or ACTION REQUIRED item, with evidence;
5. Confirmation of which required notices/attributions are present in the APK and website;
6. CI and build results, with links;
7. Items requiring adult/qualified legal review;
8. A clear status: **NOT CLEARED**, **CONDITIONALLY READY**, or **READY FOR LEGAL REVIEW**.

Do not label NovaNav “fully licensed”, “legally protected worldwide”, or “commercially cleared” until all evidence and legal approvals actually exist.

## 9. Safe execution order

1. Inspect repository, manifests, lockfiles, build configuration and shipped assets.
2. Build the ownership register and complete dependency/data/service audit.
3. Report blockers and evidence before changing or removing any dependency.
4. Prepare draft proprietary terms and notices.
5. Add CI inventory checks and package required notices.
6. Run scans, tests and APK build; inspect the resulting APK contents.
7. Commit the work on the specified branch and report exact results.
8. Stop for owner and qualified legal review before production release or public commercial distribution.

**Priority:** accuracy, traceability and respect for third-party rights. Do not rush to add a `LICENSE` file at the expense of a complete audit.
