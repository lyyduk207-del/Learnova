# EDUVERSE – Release notes (2026-12-14)

## Canva Studio
- Added browser-local draft persistence for outline and selected theme.
- Added draft restoration on return to the same browser/device.
- Added `.txt` and `.md` outline import with a 100 KB file-size guard.
- Added explicit save and confirmed reset actions.
- Added local save-time feedback and title-based PowerPoint download filename.
- Included selected theme in the export request.

## Validation
- Outline parser smoke checks: 3/3 passed.
- Full unit suite, TypeScript, ESLint and Next.js production build were not run because dependencies are not installed in this packaging environment. Run `npm ci`, then `npm test`, `npm run lint`, and `npm run build` before deployment.

## Important boundaries
- Drafts are stored in the browser's local storage only; they are not synced to Supabase.
- Canva OAuth/Connect is not implemented. Export remains a PowerPoint `.pptx` workflow.
- Production Supabase, Storage and AI provider integration require configuration and real-environment verification.
