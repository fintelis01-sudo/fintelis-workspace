# Fintelis Workspace

Fintelis Workspace is an internal property-operations workspace for managing residence information, property listings, leads, documents, workflows and team activity.

The project is a sibling application to `fintelis-main`. It maintains the Fintelis visual identity while providing a workspace-oriented interface for day-to-day operations.

## Features

- **Dashboard** — workspace overview and entry point.
- **Workboard** — property pipeline for tracking Posted, Lead / Drafted and Contacted stages.
- **Residences** — residence and unit information.
- **Sheets** — spreadsheet-style property data management.
- **Documents, Workflows and Reports** — workspace sections for operational tools.
- **Activity & Notifications** — recent workspace activity.
- **Global Search** — keyboard-accessible command palette using `Ctrl/Cmd + K`.
- **Profile & Appearance** — profile editing and light/dark theme preferences.
- **New Lead / Follow-up** — quick-entry workflow for recording owner and property information, subject to the current backend integration.

## Technology

- React and TypeScript
- Vite
- Tailwind CSS and project-specific brand tokens
- Lucide icons
- Motion animations
- Firebase Authentication
- Firestore
- Google Sheets API through the backend gateway

The application reuses selected visual components and interaction patterns from `fintelis-main`, including `Magnetic`, `TextScramble` and `CustomCursor`.

## Getting Started

### Requirements

- Node.js and npm
- Access to the project environment variables
- Firebase project configuration for authenticated features
- Backend API access for data-dependent features

### Install and run

From the frontend project directory:

```bash
npm install
npm run dev
```

The development server runs at:

```text
http://localhost:3001
```

Check the root `package.json` for the available build and preview scripts.

## Application Routes

The application uses a hash-based router in `src/lib/router.tsx`.

| Route | Page | Purpose |
|---|---|---|
| `#/login` | `pages/Auth.tsx` | Sign in |
| `#/signup` | `pages/Auth.tsx` | Account registration |
| `#/` | `pages/Dashboard.tsx` | Workspace dashboard |
| `#/sheet` | `pages/Sheet.tsx` | Spreadsheet workspace |
| `#/workBoard` | `pages/WorkBoard.tsx` | Property pipeline |
| `#/documents` | `pages/Placeholder.tsx` | Documents section |
| `#/workflows` | `pages/Placeholder.tsx` | Workflows section |
| `#/reports` | `pages/Placeholder.tsx` | Reports section |

Route names are case-sensitive in the application. Keep `/workBoard` consistent wherever the route is referenced.

## Workboard

Workboard provides a visual overview of the property pipeline:

1. **Posted** — properties that have been published.
2. **Lead / Drafted** — properties being prepared.
3. **Contacted** — qualifying lead activity.

The Workboard retrieves its source data through the authenticated backend endpoint:

```text
GET /api/gateway/v1/workboard
```

The Workboard should display source-backed information rather than inventing records or statuses. Contacted Today qualification rules must be explicitly defined before this column is populated.

## Lead Intake

The Shell's **New** action is intended to open a quick lead-entry widget.

The intake workflow captures:

- Residence
- Unit number
- Owner/contact name
- Contact number
- Property details
- Remarks
- Lead classification: Confirmed Lead or Follow-up Lead

The intended data workflow checks for an existing unit and contact before creating missing records. Existing records should be reused to avoid duplication.

The residence spreadsheets remain the source of truth for residence, unit, contact and lead records. Follow-up comments and workspace activity are stored in the existing Firestore collections.

Verify the lead-creation API and Google Sheets writes in the target environment before treating this workflow as production-ready.

## Project Structure

Main frontend locations:

| Location | Responsibility |
|---|---|
| `src/pages/` | Application pages |
| `src/components/Shell.tsx` | Navigation, New action, command palette, notifications and account menu |
| `src/components/ui.tsx` | Shared UI primitives |
| `src/lib/router.tsx` | Hash-based routing |
| `src/lib/auth.tsx` | Authentication and user profile |
| `src/lib/theme.ts` | Theme preferences |
| `src/lib/data.ts` | Data definitions and development data |

Backend locations, where present:

| Location | Responsibility |
|---|---|
| `server/index.js` | Express API gateway |
| `server/residences.js` | Residence configuration |
| `server/residence-reader.js` | Reads residence spreadsheet data |
| `server/residence-writer.js` | Writes residence spreadsheet data |
| `server/workboard-service.js` | Aggregates Workboard data |

## Data Sources

The workspace uses the existing data infrastructure:

- **Google Sheets** — residence, unit, contact and lead records.
- **Firebase Authentication** — user authentication.
- **Firestore** — user profiles, follow-up comments, personal trackers and activity logs.

Avoid creating duplicate master spreadsheets or replacing the existing data source without an approved migration plan.

## Environment Configuration

The frontend uses `VITE_API_URL` to identify the backend API base URL.

Example:

```env
VITE_API_URL=https://your-api-domain.example
```

Configure the actual value in your local environment and deployment settings. Do not commit `.env` files, service-account credentials, private keys or access tokens.

The backend also requires its own environment configuration for Firebase Admin and Google Sheets access. Configure those secrets in the backend hosting environment.

## Light and Dark Mode

Theme preferences are managed by `src/lib/theme.ts`.

- The theme is applied through the `light` class on the HTML element.
- The preference is stored in local storage under `fintelis-theme`.
- Dark mode is the default.
- The light palette is defined in the `:root.light` block in `src/index.css`.

Use the existing brand tokens for new components instead of introducing unrelated hard-coded colours.

## Sheets: Wired and Visual-Only Features

The current Sheets interface includes the following wired interactions:

- Cell selection and range dragging
- Keyboard navigation and editing
- Enter, Tab and Escape controls
- Typed editors for supported column types
- Bulk status and owner updates
- Details panel editing
- Column visibility controls
- Add row
- Range Sum, Average and Count
- Panel toggles

Some interface elements remain visual-only, including most menu-bar and toolbar actions, views, saved filters, sheet tabs, add column, share and history. Check the implementation before relying on these actions.

## Profile Editing

`updateMyProfile()` in `src/lib/auth.tsx` updates the user's Firestore profile under:

```text
users/{email}
```

Profile fields include display name, NRIC/passport, internship dates and focus residence. Email is used as the primary key and is read-only in the profile interface.

Firestore rules must restrict profile access to the authenticated user. Review the project's actual security rules before deployment.

## Deployment

The frontend can be deployed through Vercel when the Vercel project is connected to the correct Git repository and production branch.

Before deploying:

1. Confirm the correct Git remote and production branch.
2. Ensure environment variables are configured in Vercel.
3. Confirm the frontend build command and output directory match the Vite project configuration.
4. Confirm the backend API is deployed and reachable.
5. Test authentication and data-dependent pages on the production URL.

A successful frontend deployment does not automatically mean a separately hosted Express backend has been deployed.

## Development Notes

- Preserve the existing Fintelis brand identity and shared design tokens.
- Keep the Sheets interface simple and spreadsheet-oriented.
- Reuse existing data sources and APIs where possible.
- Avoid duplicate unit, contact and lead records.
- Do not expose credentials or private environment files in Git.
- Test data-writing features with a controlled sample before using live records.

---

**Fintelis Workspace**  
Internal property operations workspace.