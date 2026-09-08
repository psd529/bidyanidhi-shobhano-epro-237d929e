import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function run() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.log("Missing env vars");
    return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: users, error } = await supabase.auth.admin.listUsers();
  if (error) {
    console.error(error.message);
    return;
  }
  console.log("Found users in currently connected project:");
  users.users.forEach((u) => console.log(`- ${u.email} (${u.id})`));
}

run().catch(console.error);
