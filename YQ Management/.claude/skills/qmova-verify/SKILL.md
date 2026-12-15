---
name: qmova-verify
description: Verify backend and frontend builds, TypeScript types, and automated tests before finishing any code change or phase. Use whenever the user asks to verify, test, check build, or finish a task.
---
Before reporting completion on any code change:
1. Run backend TypeScript build and relevant Jest test suites.
2. Run frontend production build (`npm run build`) to confirm zero TypeScript or Next.js Pages Router errors.
3. Check `git diff --stat` to confirm no unintended files, `.env` secrets, or production configs were touched.
4. Report exact commands run and pass/fail counts.
