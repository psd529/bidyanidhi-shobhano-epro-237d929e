# Plan: Historical Entry Draft/Activate Implementation

Implementing a robust Draft/Activate workflow for Historical Entry in Bidyanidhi ERP, ensuring no impact on live accounting until final approval.

## User Review Required

> [!IMPORTANT]
> - Historical Entry will now remain in "Draft" (খসড়া) state and will NOT affect balances until "Activated" (সক্রিয়).
> - Activation requires all members to have an entry or explicitly be skipped/validated.
> - A "Cut-off Date" must be selected before starting.

- **Terminology Check**: Using "খসড়া" for Draft and "সক্রিয় করুন" for Activate.
- **Workflow**: 1. Set Cut-off Date -> 2. Enter Member Data (Draft) -> 3. Validate -> 4. Final Activation.

## Technical Details

### 1. Database Schema Updates
- **`app_settings`**:
    - Add `historical_cut_off_date` (DATE)
    - Add `historical_mode_status` (ENUM: 'idle', 'in_progress', 'activated')
- **`member_opening_balances`**:
    - Add `status` (ENUM: 'draft', 'ready', 'activated')
    - Ensure `is_historical` defaults to true for these records.

### 2. Logic Changes
- **`src/lib/historical-mode.ts`**:
    - Update `guardWrite` to check `app_settings.historical_mode_status`.
    - Block balance updates if status is not 'activated'.
- **`src/routes/_authenticated/historical.tsx`**:
    - New UI for "Cut-off Date" selection.
    - Updated "Opening Balance" tab to show Draft status.
    - New "Activation" tab with summary and validation.
- **`src/lib/opening-materialize.ts`**:
    - This will be the place where the "Activation" RPC/Logic resides.
    - When activating, it will set the status of all draft records to 'activated'.

### 3. Validation Logic
- Check for duplicate member entries.
- Identify members without any historical entry (mandatory check).
- Verify loan consistency (total payable vs principal + profit).

### 4. Security
- Use existing `isAdmin` check for activation actions.
- Audit logging for Activation event.
