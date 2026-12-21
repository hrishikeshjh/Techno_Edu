## Summary
<!-- Briefly explain what this PR changes and why. -->

## Type of Change
- [ ] Feature (`feat`)
- [ ] Bug fix (`fix`)
- [ ] Exam blueprint / resource update
- [ ] Documentation (`docs`)
- [ ] UI / animation polish (`chore`)

## Verification Checklist
- [ ] `npm run build` passes (`tsc && vite build`)
- [ ] `node --test tests/roadmap/blueprints.test.mjs` passes
- [ ] `npm test` passes
- [ ] `npm run test:auth` passes
- [ ] `npm run test:admin` passes
- [ ] Course isolation respected (no unenrolled exam leaks)
- [ ] No secrets, `.env` files, or broken external/thumbnail links added
- [ ] Mobile & dark mode layouts checked (if UI changed)
