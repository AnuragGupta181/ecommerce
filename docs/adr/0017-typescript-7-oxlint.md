# 0017. TypeScript 7 and Oxlint in every app

- Status: Accepted
- Date: 2027-01-02
- Deciders: repository owner

## Context

`backend/` and `web/` type-checked with TypeScript 7 through an alias, `typescript7`, while `typescript` stayed at 6 for ESLint.
`frontend/` and `mobile/` used 6 only. typescript-eslint supports TypeScript below 6.1 ([its version page](https://typescript-eslint.io/users/dependency-versions)),
so ESLint was what kept two compilers installed.

## Decision

1. **Oxlint replaces ESLint in all four apps**, configured in each app's `.oxlintrc.json`. Its `correctness` rules are on, plus the rules
   ESLint enforced outside that group. `pnpm lint` and `yarn lint` are still the commands.
2. **TypeScript 7 is `typescript`** in `backend/`, `frontend/` and `web/`. Next's build runs the project's `tsc`, so it uses 7 as well.
3. **`mobile/` keeps `typescript` at 6 and type-checks with the `typescript7` alias.** Expo SDK 57 pins 6, and CI runs `npx expo install --check`.
   Drop the alias when an Expo SDK asks for 7.
4. **`typescript/no-floating-promises` is on** in `backend/`, `frontend/` and `web/tests/`, where a forgotten `await` hides a failure. It is off
   in the web and mobile app code, which starts query refreshes without waiting on purpose.

## Consequences

- Rules Oxlint does not have: `@next/next/no-location-assign-relative-destination`, `react/no-deprecated` and `react/require-render-return`
  (the last one is for class components, which we do not use). `no-undef`, `import/no-unresolved` and `import/export` are left to the type checker.
- Expo's three own rules run through Oxlint's JavaScript plugin support, which is still alpha. If an update breaks them, pin Oxlint.
- `oxlint-tsgolint` is built on TypeScript 7 and carries its version number (7.1.2000 is TypeScript 7.1.2). Update it with `typescript`.
- `eslint-disable` comments still work in Oxlint.
- Rules that are new and stricter than before are off where they only flagged intended code. Some of the accessibility ones
  (`jsx-a11y/*` set to `off` in `frontend/` and `web/`) are worth a separate look.
