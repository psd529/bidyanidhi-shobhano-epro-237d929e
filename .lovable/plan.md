# Site Title and Meta Description Update Plan

This plan updates the site-wide title and description while preserving page-specific context.

## User Review Required

> [!IMPORTANT]
> The current title is: **"বিদ্যানিধি ঋণদান ও সমবায় সমিতি — বাংলা ERP"**
> The current description is: **"সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট — বিদ্যানিধি সমিতির সম্পূর্ণ বাংলা ERP। অফলাইনেও চলে, নেট এলে অটো সিঙ্ক।"**

Please choose one of the following for both Title and Description:
1. **Keep current values** (Bengali)
2. **Let Lovable write it** (AI generated)
3. **Provide your own** (Write them in the chat)

## Proposed Changes

### Metadata Management
- Update `src/routes/__root.tsx` to set the new global base title and description.
- Update `src/routes/index.tsx` (Home) to use the new branding.
- Batch update all route files in `src/routes/` and `src/routes/_authenticated/` that define a `head()` function to maintain consistency.
- Page-specific titles will be updated to: `[Page Name] — [New Site Title]`.

### Technical Details
- **Base Title**: To be determined by user choice.
- **Base Description**: To be determined by user choice.
- **Implementation**: Parallel edits across all 20+ route files identified in the forensic audit.
- **Social Tags**: `og:title`, `og:description`, `twitter:title`, and `twitter:description` will be mirrored to match the chosen title/description.

## Verification Plan

### Automated Checks
- Validate that `head()` functions in all modified routes return valid metadata objects.
- Ensure no broken imports or syntax errors are introduced during the batch update.

### Manual Verification
- Check the browser tab title on the Home page and several authenticated pages (Dashboard, Members, etc.).
- Inspect the `<head>` section in the live preview to verify `<meta name="description">` and Open Graph tags.
