import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const getHistoricalSyncState = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ memberId: z.string().optional() }).parse(data))
  .handler(async ({ data }) => {
    // Check members missing opening balance
    const { data: missingOpening } = await supabase
      .from("members")
      .select("id, member_no, full_name")
      .eq("is_historical", true);
      
    const { data: openings } = await supabase
      .from("member_opening_balances")
      .select("member_id");
      
    const openingMemberIds = new Set(openings?.map(o => o.member_id) || []);
    const orphanedMembers = missingOpening?.filter(m => !openingMemberIds.has(m.id)) || [];

    // Check for "ghost" legacy records that materializeOpening might have missed
    // if member_no changed or other edge cases
    let ghostRecords = { loans: 0, savings: 0 };
    if (data.memberId) {
        const { count: loanCount } = await supabase
            .from("loans")
            .select("*", { count: 'exact', head: true })
            .eq("member_id", data.memberId)
            .like("loan_no", "OB-%");
            
        const { count: savingsCount } = await supabase
            .from("savings_accounts")
            .select("*", { count: 'exact', head: true })
            .eq("member_id", data.memberId)
            .like("account_no", "OB-%");
            
        ghostRecords = { loans: loanCount || 0, savings: savingsCount || 0 };
    }

    return {
      orphanedMembersCount: orphanedMembers.length,
      orphanedMembers: orphanedMembers.slice(0, 10),
      ghostRecords
    };
  });
