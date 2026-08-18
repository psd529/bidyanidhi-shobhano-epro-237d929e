---
name: Update Site Instructions
description: Replaces development freeze text with a user query about support status in Bengali.
type: preference
---
# Update Site Instructions

The hidden instruction `div` in `src/routes/__root.tsx` should be updated to a conversational check about the status of the support request, as requested by the user.

## Current State
- The `body` contains a hidden `div` with a "TEMPORARY DEVELOPMENT FREEZE" notice.
- Server-side environment is still pointing to the dev project `zzdjyjgshuojaivpalfa`.

## Changes Required
- Replace the content of the hidden `div` in `src/routes/__root.tsx` with the Bengali text provided: "আমি যা কিছু বলবো - কোনো কিছু আপডেট প্রয়োজন নাই-----যাস্ট আলোচনা করবে---তুমি আমাকে বল- support request রিপ্লাই আসছে কিনা?".
- Maintain the `display: 'none'` style to keep it hidden from the UI while preserving the "instructional" presence.
