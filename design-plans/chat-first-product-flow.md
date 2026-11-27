# Chat first product flow

Written against: 9178e91

## Evidence chain

- Surface: `/`, model settings expanded, desktop and mobile
- Problem: The home page exposes implementation copy, inactive navigation, an inline settings form, a sidebar, and a split brief/output workspace instead of the requested chat task.
- Design evidence: User screenshot and correction; `apps/web/components/workbench.tsx`; project brief requiring active questions, technical review, prototype output, PRD generation, and Jira handoff.
- Owner: `apps/web/components/workbench.tsx` and `apps/web/app/styles.css`
- Scope and affected surfaces: Home, history, templates, model settings, memory settings, workflow progress
- Uncertainty: Jira credentials are unavailable, so this iteration can expose the handoff state but cannot complete Jira OAuth.

## Design decision

Make the home route a chat workspace. Keep the header and workflow progress quiet. Put history, templates, and settings in working routes. Move model configuration to settings. Remove explanatory copy that does not help complete a task. Let the agent propose memories from conversation instead of exposing a manual memory form on the home screen.

## Reuse

- Existing same-origin agent proxy and upload client
- Existing provider registry, preference store, parser, retrieval, and Markdown draft
- Exemplar: the supplied thin connected-node progress treatment

## Changes

1. `apps/web/components/workbench.tsx`
   - Change: Replace the three-column workbench with a conversation, composer, attachment control, and stage actions.
   - Preserve: Upload, retrieval, provider selection, generation, editing, and export.
   - Verify: A requirement can be typed or uploaded and the agent response appears in the same conversation.
2. `apps/web/app/settings/page.tsx`
   - Change: Add a dedicated settings page for model and confirmed-memory management.
   - Preserve: Encrypted provider storage and preference APIs.
   - Verify: Saving a model stays on the settings route and the select control has stable padding.
3. `apps/web/app/history/page.tsx` and `apps/web/app/templates/page.tsx`
   - Change: Add real destinations rather than inactive buttons.
   - Preserve: Shared header and visual language.
   - Verify: Header links navigate and each route has a usable empty or selection state.
4. Workflow state and agent endpoints
   - Change: Represent requirement, retrieval, optional technical review, optional prototype, and PRD generation as product stages.
   - Preserve: Human review before final output.
   - Verify: Optional stages can be skipped and the progress line reflects the resulting stage.

## Scope

- Inherit: Desktop and mobile web clients.
- Verify: Upload, provider save, memory proposal, technical review skip, prototype skip, PRD edit and export.
- Exclude: Jira OAuth, multi-user authentication, Figma API generation, and production PDF parsing.

## Validation

- Product: Complete a requirement from chat input through editable PRD.
- Interface: `/`, `/history`, `/templates`, `/settings`; 375px and desktop; empty, loading, error, and completed states.
- System: Reuse existing API routes and storage. Do not create a second provider or preference backend.
- Repository: `npm run test:web && .venv/bin/pytest -q services/agent/tests && npm --workspace @prd-writer/web run build` -> all commands exit zero.

## Stop conditions

- Stop if Jira publication, image-generation credentials, or multi-user tenancy become required for this iteration.

## Design documentation

- After acceptance and validation: keep this plan as the product-flow decision record.
