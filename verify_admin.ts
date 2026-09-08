import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function run() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.log("Missing environment variables for service role audit.");
    return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  console.log("Checking project:", SUPABASE_URL);

  // List all users to verify existence
  const { data: users, error: authError } = await supabase.auth.admin.listUsers();
  if (authError) {
    console.error("Auth listing error:", authError.message);
  } else {
    const target = users.users.find((u) => u.email === "pankajdasofficial529@gmail.com");
    if (target) {
      console.log(`Pankaj Auth FOUND: ${target.id}`);
      const { data: roles } = await supabase
        .from("user_roles")
        .select("*")
        .eq("user_id", target.id);
      console.log(`Roles: ${JSON.stringify(roles)}`);
    } else {
      console.log("Pankaj Auth NOT FOUND in this project.");
    }

    const current = users.users.find((u) => u.email === "jagathpriya529@gmail.com");
    if (current) {
      console.log(`Jagath Auth FOUND: ${current.id}`);
      const { data: roles } = await supabase
        .from("user_roles")
        .select("*")
        .eq("user_id", current.id);
      console.log(`Jagath Roles: ${JSON.stringify(roles)}`);
    }
  }

  // Check app_settings state
  const { data: settings } = await supabase
    .from("app_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();
  console.log("App Settings:", JSON.stringify(settings));
}

run().catch(console.error);
