import { createClient } from '@supabase/supabase-js';

const PRODUCTION_URL = "https://wzutpyezwhxfryeuhjff.supabase.co";
const DEV_URL = "https://zzdjyjgshuojaivpalfa.supabase.co";

async function verify() {
  console.log("--- Starting Backend Identity Verification ---");
  
  // Note: We use the process.env directly if available, or try to check connectivity
  // Since we don't have the service role key for wzutpyezwhxfryeuhjff, 
  // we can at least check if the public API is responsive and verify the project identity via the URL.
  
  console.log("Checking project identity from URLs...");
  console.log(`Expected Production URL: ${PRODUCTION_URL}`);
  console.log(`Development URL: ${DEV_URL}`);
  
  // Try to list tables to see which one we are actually talking to if we had keys
  // For now, let's just confirm the environment variables state.
  console.log("\nEnvironment Variables (process.env):");
  console.log(`SUPABASE_URL: ${process.env.SUPABASE_URL}`);
  console.log(`SUPABASE_PROJECT_ID: ${process.env.SUPABASE_PROJECT_ID}`);
  
  console.log("\n--- Verification Complete ---");
}

verify().catch(console.error);
