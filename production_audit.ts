import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || "https://wzutpyezwhxfryeuhjff.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function audit() {
  console.log("--- PRODUCTION SOURCE-OF-TRUTH AUDIT ---");
  console.log(`Querying Project: ${SUPABASE_URL}`);
  
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    console.log("CRITICAL: SUPABASE_SERVICE_ROLE_KEY is missing. Environment is NOT aligned for server-side audit.");
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // 1. Verify Pankaj Auth existence
  const { data: users, error: authError } = await supabase.auth.admin.listUsers();
  if (authError) {
    console.error("Auth Audit Error:", authError.message);
  } else {
    const pankaj = users.users.find(u => u.email === 'pankajdasofficial529@gmail.com');
    if (pankaj) {
      console.log(`Pankaj Auth: EXISTS (ID: ${pankaj.id})`);
      
      // 2. Check Role
      const { data: roleData, error: roleError } = await supabase
        .from('user_roles')
        .select('*')
        .eq('user_id', pankaj.id);
      
      if (roleError) {
        console.error("Role Check Error:", roleError.message);
      } else {
        console.log(`Pankaj Roles: ${JSON.stringify(roleData)}`);
      }
    } else {
      console.log("Pankaj Auth: NOT FOUND in this project.");
    }
    
    const jagath = users.users.find(u => u.email === 'jagathpriya529@gmail.com');
    if (jagath) {
       console.log(`Jagath Auth: EXISTS (ID: ${jagath.id})`);
    }
  }

  // 3. Verify Table Existence/Data
  const tables = ['members', 'vouchers', 'loans', 'app_settings', 'member_opening_balances'];
  for (const table of tables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`Table ${table}: ERROR (${error.message})`);
    } else {
      console.log(`Table ${table}: EXISTS (Count: ${count})`);
    }
  }

  console.log("--- AUDIT COMPLETE ---");
}

audit().catch(console.error);
