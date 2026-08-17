DO $$
BEGIN
    PERFORM public.save_member_opening(
        '43e8f285-e03b-482b-af74-9d678ce68453'::uuid, 
        '2024-01-01'::date,                           
        100.50,                                       
        0,                                            
        0,                                            
        0,                                            
        'monthly',                                    
        1,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        0,                                            
        'Final Security Verification'::text,                    
        NULL::uuid                                    
    );
END $$;

SELECT id, member_id, savings_opening, status, is_historical, note, created_by 
FROM member_opening_balances 
WHERE member_id = '43e8f285-e03b-482b-af74-9d678ce68453';
