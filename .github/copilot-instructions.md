# School Management System — Frontend Design Instructions

- Preserve the professional, minimal forest-green visual identity defined in `docs/design/ui-design.md`.
- Reuse the Tailwind theme in `client/src/index.css` and shared primitives in `client/src/components/ui/`.
- Use Lucide icons, semantic colors and accessible focus states consistently.
- Keep desktop productivity layouts practical and responsive; avoid oversized headings, excessive rounding, gradients and decorative UI.
- Build feature-oriented React modules and keep API, authentication and presentation responsibilities separated.
- Use React Context only for authentication state; do not add Redux or another global state library for MVP features.
- Keep CSRF tokens in application memory. Never store credentials, session identifiers or authentication tokens in localStorage or sessionStorage.
- Every route guard must complement backend authorization; never treat the frontend role check as security.
- Redirect users with `mustChangePassword` to password change before ordinary protected pages.
- Do not fabricate dashboard statistics or create CRUD interfaces for modules whose backend APIs do not exist.
- Keep implemented Admin and Teacher navigation limited to approved MVP scope.
