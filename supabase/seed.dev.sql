-- =====================================================================
-- SLV Properties: DEVELOPMENT-ONLY sample seed data (supabase/seed.dev.sql)
--
-- WARNING: DO NOT run in production!
-- Contains fictional Bangalore properties, customers, leads, appointments,
-- employees, and attendance rows matching reference/dashboard-design.pdf.
-- Safe to run once after migrations + supabase/seed.sql on a dev database.
-- =====================================================================

-- 1. Dev staff users (placeholder .local emails, no real credentials)
do $$
declare
  v_super_role uuid := (select id from roles where name = 'Super admin');
  v_sales_role uuid := (select id from roles where name = 'Sales manager');
  v_prop_role  uuid := (select id from roles where name = 'Property manager');
  v_fa_role    uuid := (select id from roles where name = 'Field agent');

  v_u_super uuid := '11111111-1111-4111-8111-111111111101';
  v_u_emp1  uuid := '11111111-1111-4111-8111-111111111102';
  v_u_emp2  uuid := '11111111-1111-4111-8111-111111111103';
  v_u_emp3  uuid := '11111111-1111-4111-8111-111111111104';
  v_u_emp4  uuid := '11111111-1111-4111-8111-111111111105';
  v_u_emp5  uuid := '11111111-1111-4111-8111-111111111106';

  v_o1 uuid := '22222222-2222-4222-8222-222222222201';
  v_o2 uuid := '22222222-2222-4222-8222-222222222202';
  v_o3 uuid := '22222222-2222-4222-8222-222222222203';
  v_o4 uuid := '22222222-2222-4222-8222-222222222204';
  v_o5 uuid := '22222222-2222-4222-8222-222222222205';
  v_o6 uuid := '22222222-2222-4222-8222-222222222206';

  v_ca uuid := '22222222-2222-4222-8222-222222222211';
  v_cb uuid := '22222222-2222-4222-8222-222222222212';
  v_cc uuid := '22222222-2222-4222-8222-222222222213';
  v_cd uuid := '22222222-2222-4222-8222-222222222214';
  v_ce uuid := '22222222-2222-4222-8222-222222222215';
  v_cf uuid := '22222222-2222-4222-8222-222222222216';
  v_cg uuid := '22222222-2222-4222-8222-222222222217';
  v_ch uuid := '22222222-2222-4222-8222-222222222218';

  v_p1 uuid := '33333333-3333-4333-8333-333333333301';
  v_p2 uuid := '33333333-3333-4333-8333-333333333302';
  v_p3 uuid := '33333333-3333-4333-8333-333333333303';
  v_p4 uuid := '33333333-3333-4333-8333-333333333304';
  v_p5 uuid := '33333333-3333-4333-8333-333333333305';
  v_p6 uuid := '33333333-3333-4333-8333-333333333306';
  v_p7 uuid := '33333333-3333-4333-8333-333333333307';

  v_la uuid := '44444444-4444-4444-8444-444444444401';
  v_lb uuid := '44444444-4444-4444-8444-444444444402';
  v_lc uuid := '44444444-4444-4444-8444-444444444403';
  v_ld uuid := '44444444-4444-4444-8444-444444444404';
  v_le uuid := '44444444-4444-4444-8444-444444444405';
  v_lf uuid := '44444444-4444-4444-8444-444444444406';
  v_lg uuid := '44444444-4444-4444-8444-444444444407';
  v_lh uuid := '44444444-4444-4444-8444-444444444408';
begin
  -- Auth users
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_u_super, 'admin@slv-dev.local',   '{"full_name":"Chirag MV"}'),
    (v_u_emp1,  'emp01@slv-dev.local',   '{"full_name":"Employee 01"}'),
    (v_u_emp2,  'emp02@slv-dev.local',   '{"full_name":"Employee 02"}'),
    (v_u_emp3,  'emp03@slv-dev.local',   '{"full_name":"Employee 03"}'),
    (v_u_emp4,  'emp04@slv-dev.local',   '{"full_name":"Employee 04"}'),
    (v_u_emp5,  'emp05@slv-dev.local',   '{"full_name":"Employee 05"}')
  on conflict (id) do nothing;

  update profiles set role_id = v_super_role, job_title = 'Super admin',      phone = '+919800000101', status = 'active',  last_active_at = now() where id = v_u_super;
  update profiles set role_id = v_sales_role, job_title = 'Sales manager',    phone = '+919800000102', status = 'active',  last_active_at = now() - interval '12 minutes' where id = v_u_emp1;
  update profiles set role_id = v_prop_role,  job_title = 'Property manager', phone = '+919800000103', status = 'active',  last_active_at = now() - interval '1 hour' where id = v_u_emp2;
  update profiles set role_id = v_fa_role,    job_title = 'Field agent',      phone = '+919800000104', status = 'active',  last_active_at = now() - interval '30 minutes' where id = v_u_emp3;
  update profiles set role_id = v_fa_role,    job_title = 'Field agent',      phone = '+919800000105', status = 'active',  last_active_at = now() - interval '1 day' where id = v_u_emp4;
  update profiles set role_id = v_fa_role,    job_title = 'Sales executive',  phone = '+919800000106', status = 'invited' where id = v_u_emp5;

  -- Customers (owners, buyers, tenants)
  insert into customers (id, type, full_name, phone, email, assigned_to) values
    (v_o1, 'owner',  'Owner 01', '+919811100001', 'owner01@slv-dev.local', v_u_emp2),
    (v_o2, 'owner',  'Owner 02', '+919811100002', 'owner02@slv-dev.local', v_u_emp2),
    (v_o3, 'owner',  'Owner 03', '+919811100003', 'owner03@slv-dev.local', v_u_emp2),
    (v_o4, 'owner',  'Owner 04', '+919811100004', 'owner04@slv-dev.local', v_u_emp2),
    (v_o5, 'owner',  'Owner 05', '+919811100005', 'owner05@slv-dev.local', v_u_emp2),
    (v_o6, 'owner',  'Owner 06', '+919811100006', 'owner06@slv-dev.local', v_u_emp2),
    (v_ca, 'buyer',  'Client A', '+919822200001', 'clienta@slv-dev.local', v_u_emp1),
    (v_cb, 'buyer',  'Client B', '+919822200002', 'clientb@slv-dev.local', v_u_emp1),
    (v_cc, 'buyer',  'Client C', '+919822200003', 'clientc@slv-dev.local', v_u_emp1),
    (v_cd, 'buyer',  'Client D', '+919822200004', 'clientd@slv-dev.local', v_u_emp1),
    (v_ce, 'buyer',  'Client E', '+919822200005', 'cliente@slv-dev.local', v_u_emp3),
    (v_cf, 'tenant', 'Client F', '+919822200006', 'clientf@slv-dev.local', v_u_emp3),
    (v_cg, 'buyer',  'Client G', '+919822200007', 'clientg@slv-dev.local', v_u_emp1),
    (v_ch, 'buyer',  'Client H', '+919822200008', 'clienth@slv-dev.local', v_u_emp3)
  on conflict (id) do nothing;

  -- Properties matching the PDF design
  insert into properties (id, title, listing_type, property_type, bhk, price, area_sqft, locality, city, possession, status, owner_id, assigned_to, view_count) values
    (v_p1, '2 BHK Apartment',        'sale', 'apartment',  2,  8500000, 1180, 'Yelahanka',   'Bangalore', 'ready',              'draft',                v_o1, v_u_emp2, 12500),
    (v_p2, '3 BHK Villa',            'sale', 'villa',      3, 18000000, 2450, 'Jakkur',      'Bangalore', 'ready',              'draft',                v_o2, v_u_emp2,  8700),
    (v_p3, '3 BHK Apartment',        'sale', 'apartment',  3, 12000000, 1650, 'Hebbal',      'Bangalore', 'under_construction', 'draft',                v_o3, v_u_emp2, 10300),
    (v_p4, 'Green Acres Plot 14',    'sale', 'plot',      null, 8000000, 1500, 'Devanahalli', 'Bangalore', 'ready',              'pending_verification', v_o4, v_u_emp2,  1200),
    (v_p5, 'Central Plaza, Shop 6',  'rent', 'commercial', null,  45000,  750, 'Indiranagar', 'Bangalore', 'ready',              'in_review',            v_o5, v_u_emp2,   640),
    (v_p6, '2 BHK Flat',             'rent', 'apartment',  2,     28000, 1100, 'Hebbal',      'Bangalore', 'ready',              'rented',               v_o6, v_u_emp2,  5100),
    (v_p7, 'Legacy Corner Plot 9',   'sale', 'plot',      null, 6200000, 1200, 'Whitefield',  'Bangalore', 'ready',              'rejected',             v_o4, v_u_emp2,   210)
  on conflict (id) do nothing;

  -- Verify documents on p1, p2, p3 so they pass publish rules cleanly
  update property_documents set status = 'verified' where property_id in (v_p1, v_p2, v_p3);
  update properties set status = 'active' where id in (v_p1, v_p2, v_p3);

  -- Partial documents for verification queue realism
  update property_documents set status = 'received'
   where property_id = v_p4 and doc_type in ('title_deed','tax_receipt','owner_id_proof');
  update property_documents set status = 'received', expires_at = (now() at time zone 'Asia/Kolkata')::date + 10
   where property_id = v_p5 and doc_type in ('title_deed','tax_receipt','encumbrance_certificate','approved_plan','owner_id_proof');
  update property_documents set status = 'rejected', note = 'Ownership mismatch on uploaded copy'
   where property_id = v_p7 and doc_type = 'title_deed';

  -- Leads across every pipeline stage
  insert into leads (id, customer_id, property_id, source, stage, listing_type, property_type, bhk, budget_min, budget_max, preferred_localities, possession, assigned_to, created_at) values
    (v_la, v_ca, v_p1, 'website',  'new',         'sale', 'apartment', 2,  5500000,  9000000, array['Yelahanka'],          'ready',              v_u_emp1, now() - interval '2 days'),
    (v_lb, v_cb, v_p4, 'whatsapp', 'new',         'sale', 'plot',     null, 6500000, 12000000, array['Devanahalli'],        'ready',              v_u_emp1, now() - interval '4 days'),
    (v_lc, v_cc, v_p2, 'referral', 'contacted',   'sale', 'villa',     3, 16000000, 24000000, array['Jakkur'],             'ready',              v_u_emp1, now() - interval '6 days'),
    (v_ld, v_cd, v_p3, 'website',  'contacted',   'sale', 'apartment', 3,  8000000, 13000000, array['Hebbal','Jakkur'],    'under_construction', v_u_emp1, now() - interval '8 days'),
    (v_le, v_ce, v_p1, 'website',  'site_visit',  'sale', 'apartment', 2,  7500000,  9500000, array['Yelahanka','Hebbal'], 'ready',              v_u_emp3, now() - interval '10 days'),
    (v_lf, v_cf, v_p6, 'whatsapp', 'site_visit',  'rent', 'apartment', 2,    18000,    30000, array['Hebbal'],             'ready',              v_u_emp3, now() - interval '12 days'),
    (v_lg, v_cg, v_p3, 'referral', 'negotiation', 'sale', 'apartment', 3, 10000000, 13000000, array['Hebbal'],             'under_construction', v_u_emp1, now() - interval '15 days'),
    (v_lh, v_ch, v_p2, 'website',  'new',         'sale', 'villa',     3, 16000000, 20000000, array['Jakkur'],             'ready',              v_u_emp3, now() - interval '20 days')
  on conflict (id) do nothing;

  -- Walk Client H through full funnel so report_overview() & deals table are realistic
  update leads set stage = 'contacted'   where id = v_lh;
  update leads set stage = 'site_visit'  where id = v_lh;
  update leads set stage = 'negotiation' where id = v_lh;
  update leads set stage = 'closed_won'  where id = v_lh;
  update deals set final_price = 17800000, commission = 356000 where lead_id = v_lh;

  -- Appointments across this week (relative to current Asia/Kolkata time)
  insert into appointments (property_id, lead_id, customer_id, assigned_to, scheduled_at, duration_minutes, status, notes) values
    (v_p1, v_le, v_ce, v_u_emp3, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '16 hours', 45, 'confirmed', 'Afternoon site visit'),
    (v_p2, v_lc, v_cc, v_u_emp1, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '18 hours 30 minutes', 60, 'confirmed', 'Family visit'),
    (v_p3, v_ld, v_cd, v_u_emp3, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '1 day 11 hours', 45, 'pending',   'First walkthrough'),
    (v_p4, v_lb, v_cb, v_u_emp2, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '2 days 14 hours', 45, 'pending',   'Plot inspection'),
    (v_p5, null, v_o5, v_u_emp1, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '3 days 16 hours 30 minutes', 30, 'confirmed', 'Shop handover discussion');

  -- Compute sample matches
  perform refresh_matches(v_la);
  perform refresh_matches(v_lc);
  perform refresh_matches(v_ld);
  perform refresh_matches(v_le);

  -- Today's dev attendance
  insert into attendance (user_id, work_date, checked_in_at, status) values
    (v_u_super, (now() at time zone 'Asia/Kolkata')::date, now() - interval '3 hours', 'present'),
    (v_u_emp1,  (now() at time zone 'Asia/Kolkata')::date, now() - interval '2 hours', 'present'),
    (v_u_emp2,  (now() at time zone 'Asia/Kolkata')::date, now() - interval '2 hours', 'present'),
    (v_u_emp3,  (now() at time zone 'Asia/Kolkata')::date, now() - interval '1 hour',  'present'),
    (v_u_emp4,  (now() at time zone 'Asia/Kolkata')::date, null,                       'on_leave')
  on conflict (user_id, work_date) do nothing;

  -- Sample pending access request
  insert into access_requests (user_id, module, reason, status) values
    (v_u_emp3, 'matching', 'Need Matching AI access to recommend properties during site visits.', 'pending');
end $$;
