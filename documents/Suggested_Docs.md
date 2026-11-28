# Suggested Additional Documentation

To help onboarding and ongoing maintenance, consider adding these documents:

- `README.md` (root) — Short project summary, quickstart, build and run commands.
- `CONTRIBUTING.md` — PR process, code style, branch naming, review checklist.
- `ENVIRONMENT.md` or `.env.example` — List of environment variables, required keys (PORT, DB_URL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, GOOGLE_CLIENT_ID, etc.).
- `API_REFERENCE.md` or generated OpenAPI docs — human-friendly API endpoints, request/response examples.
- `MIGRATION_CHECKLIST.md` — step-by-step guide for Expo → RN CLI migration with file-by-file tasks.
- `RELEASE_NOTES.md` — template for release process and changelogs.
- `TESTING_GUIDE.md` — unit, integration, and E2E testing instructions and commands.
- `ARCHITECTURE.md` — system-level diagrams, component responsibilities, and sequence diagrams for key flows (search, booking, payment).
- `SECURITY.md` — secrets handling, token policies, webhook signing verification, and secure storage recommendations.
- `OPERATIONS.md` — deployment steps, backups, monitoring, logging, and incident runbook.

Recommend starting with `README.md`, `.env.example`, and `CONTRIBUTING.md`.
