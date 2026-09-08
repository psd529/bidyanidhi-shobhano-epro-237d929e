import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function run() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.log("Missing credentials.");
    return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // 1. Check if save_member_opening RPC exists (by trying to call it with dummy data that fails validation but checks existence)
  const { error: rpcError } = await supabase.rpc("save_member_opening", {
    p_member_id: "00000000-0000-0000-0000-000000000000",
  });
  console.log(
    "RPC Existence Check:",
    rpcError?.message === "Invalid member ID"
      ? "RPC FOUND & ACCESSIBLE"
      : "RPC CHECK RESULT: " + rpcError?.message,
  );

  // 2. Check if activate_historical_opening RPC exists
  const { error: actError } = await supabase.rpc("activate_historical_opening", {
    actor_id: "00000000-0000-0000-0000-000000000000",
  });
  console.log(
    "Activation RPC Existence Check:",
    actError?.message.includes("Could not find")
      ? "NOT FOUND"
      : "FOUND (Result: " + actError?.message + ")",
  );
}

run().catch(console.error);
