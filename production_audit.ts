import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function run() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.log("CRITICAL: Missing credentials for audit.");
    return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  console.log("--- PRODUCTION IDENTITY AUDIT ---");
  console.log("Target Project URL:", SUPABASE_URL);

  // 1. Verify Auth Users (Pankaj)
  const { data: users, error: authError } = await supabase.auth.admin.listUsers();
  if (authError) {
    console.log("Auth Listing Error:", authError.message);
  } else {
    const pankaj = users.users.find((u) => u.email === "pankajdasofficial529@gmail.com");
    if (pankaj) {
      console.log(`Pankaj FOUND (UUID: ${pankaj.id})`);
      const { data: roles } = await supabase
        .from("user_roles")
        .select("*")
        .eq("user_id", pankaj.id);
      console.log(`Pankaj Roles: ${JSON.stringify(roles)}`);
    } else {
      console.log("Pankaj NOT FOUND in this Auth system.");
    }

    const current = users.users.find((u) => u.email === "jagathpriya529@gmail.com");
    if (current) {
      console.log(`Jagath FOUND (UUID: ${current.id})`);
      const { data: jRoles } = await supabase
        .from("user_roles")
        .select("*")
        .eq("user_id", current.id);
      console.log(`Jagath Roles: ${JSON.stringify(jRoles)}`);
    }
  }

  // 2. Check App Settings
  const { data: settings } = await supabase
    .from("app_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();
  console.log("Global Settings:", JSON.stringify(settings));

  // 3. Verify member_opening_balances RLS/Grants (Indirectly via table existence check)
  const { data: obData, error: obError } = await supabase
    .from("member_opening_balances")
    .select("count", { count: "exact", head: true });
  console.log("Member Opening Balances Count:", obData ? obData : "Error: " + obError?.message);
}

run().catch(console.error);
