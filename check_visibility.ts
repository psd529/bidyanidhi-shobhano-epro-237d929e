import { supabase } from "./src/integrations/supabase/client";

async function check() {
  try {
    const { data, error } = await supabase
      .from('member_opening_balances')
      .select('status')
      .limit(1);
    
    if (error) {
      console.error("Visibility Error:", error);
    } else {
      console.log("Visibility Success:", data);
    }
  } catch (e) {
    console.error("Catch Error:", e);
  }
}

check();
