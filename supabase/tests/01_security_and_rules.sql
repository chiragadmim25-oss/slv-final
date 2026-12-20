-- =====================================================================
-- SLV Properties: Database security & business-rule test suite
-- Runnable in CI against PostgreSQL / Supabase via:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/01_security_and_rules.sql
--
-- Proves every Phase 2 requirement inside a rolled-back transaction so
-- it leaves no test artifacts behind.
-- =====================================================================

\set ON_ERROR_STOP on
begin;

-- Helper: switch active JWT user context inside this transaction
create or replace function pg_temp.set_actor(p_uid uuid, p_role text default 'authenticated')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claim.role', p_role, true);
  if p_role = 'anon' then
    execute 'set local role anon';
  elsif p_role = 'authenticated' then
    execute 'set local role authenticated';
  else
    execute 'reset role';
  end if;
end $$;

create or replace function pg_temp.as_admin()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  execute 'reset role';
end $$;

-- Track test count
create temp table _test_results (
  seq serial primary key,
  name text not null
);

-- =====================================================================
-- FIXTURES (created as DB owner before switching to RLS-enforced roles)
-- =====================================================================
do $$
declare
  v_super_id uuid := '00000000-0000-0000-0000-000000000101';
  v_sales_id uuid := '00000000-0000-0000-0000-000000000102';
  v_prop_id  uuid := '00000000-0000-0000-0000-000000000103';
  v_fa1_id   uuid := '00000000-0000-0000-0000-000000000104';
  v_fa2_id   uuid := '00000000-0000-0000-0000-000000000105';
  v_none_id  uuid := '00000000-0000-0000-0000-000000000106';
  v_meta_id  uuid := '00000000-0000-0000-0000-000000000107';
  v_super_role uuid;
  v_sales_role uuid;
  v_prop_role  uuid;
  v_fa_role    uuid;
  v_owner_id   uuid := '00000000-0000-0000-0000-000000000201';
  v_buyer1_id  uuid := '00000000-0000-0000-0000-000000000202';
  v_buyer2_id  uuid := '00000000-0000-0000-0000-000000000203';
  v_apt_id     uuid := '00000000-0000-0000-0000-000000000301';
  v_plot_id    uuid := '00000000-0000-0000-0000-000000000302';
  v_zero_id    uuid := '00000000-0000-0000-0000-000000000303';
  v_lead1_id   uuid := '00000000-0000-0000-0000-000000000401';
  v_lead2_id   uuid := '00000000-0000-0000-0000-000000000402';
  v_cnt integer;
begin
  select id into v_super_role from roles where name = 'Super admin';
  select id into v_sales_role from roles where name = 'Sales manager';
  select id into v_prop_role  from roles where name = 'Property manager';
  select id into v_fa_role    from roles where name = 'Field agent';

  -- Insert auth users (note v_meta_id tries to inject Super admin role_id via metadata!)
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_super_id, 'test-super@slv-test.local', '{"full_name":"Test Super"}'),
    (v_sales_id, 'test-sales@slv-test.local', '{"full_name":"Test Sales"}'),
    (v_prop_id,  'test-prop@slv-test.local',  '{"full_name":"Test PropMgr"}'),
    (v_fa1_id,   'test-fa1@slv-test.local',   '{"full_name":"Test FA One"}'),
    (v_fa2_id,   'test-fa2@slv-test.local',   '{"full_name":"Test FA Two"}'),
    (v_none_id,  'test-none@slv-test.local',  '{"full_name":"Test NoRole"}'),
    (v_meta_id,  'test-spoof@slv-test.local', jsonb_build_object('full_name','Spoofer','role_id', v_super_role::text));

  -- TEST 1: handle_new_user ignores spoofed role_id in raw_user_meta_data
  if (select role_id from profiles where id = v_meta_id) is not null then
    raise exception 'FAIL: handle_new_user accepted role_id from raw_user_meta_data!';
  end if;
  insert into _test_results (name) values ('handle_new_user ignores spoofed role_id metadata');
  raise notice 'PASS: handle_new_user ignores spoofed role_id metadata';

  -- Assign legitimate roles as DB owner
  update profiles set role_id = v_super_role, status = 'active' where id = v_super_id;
  update profiles set role_id = v_sales_role, status = 'active' where id = v_sales_id;
  update profiles set role_id = v_prop_role,  status = 'active' where id = v_prop_id;
  update profiles set role_id = v_fa_role,    status = 'active' where id = v_fa1_id;
  update profiles set role_id = v_fa_role,    status = 'active' where id = v_fa2_id;
  update profiles set status = 'active' where id = v_none_id; -- active but NO role

  -- Give Field agent matching:view so we can explicitly test cross-agent match isolation
  insert into role_permissions (role_id, module, can_view, can_create, can_edit, can_delete)
  values (v_fa_role, 'matching', true, false, false, false)
  on conflict (role_id, module) do update set can_view = true;

  -- Customers
  insert into customers (id, type, full_name, phone, email) values
    (v_owner_id,  'owner', 'Secret Owner', '+919800000001', 'secret-owner@slv-test.local'),
    (v_buyer1_id, 'buyer', 'Buyer One',    '+919800000002', 'buyer1@slv-test.local'),
    (v_buyer2_id, 'buyer', 'Buyer Two',    '+919800000003', 'buyer2@slv-test.local');

  -- Properties: apartment (6 required docs), plot (5 required docs), and one test property whose docs we wipe
  insert into properties (id, title, listing_type, property_type, bhk, price, area_sqft, locality, possession, owner_id, status) values
    (v_apt_id,  'Test 3 BHK Villa', 'sale', 'villa',     3, 18000000, 2400, 'Jakkur',      'ready',              v_owner_id, 'draft'),
    (v_plot_id, 'Test Green Plot',  'sale', 'plot',      null, 8000000, 1500, 'Devanahalli', 'ready',              v_owner_id, 'draft'),
    (v_zero_id, 'Test Zero Docs',   'sale', 'apartment', 2,  8500000, 1200, 'Yelahanka',   'under_construction', v_owner_id, 'draft');

  -- TEST 2: Seeded document counts match required_documents per property_type
  select count(*) into v_cnt from property_documents where property_id = v_apt_id;
  if v_cnt <> 6 then raise exception 'FAIL: expected 6 required docs for villa, got %', v_cnt; end if;
  select count(*) into v_cnt from property_documents where property_id = v_plot_id;
  if v_cnt <> 6 then raise exception 'FAIL: expected 6 required docs for plot (including approved layout / conversion order), got %', v_cnt; end if;
  if not exists (
    select 1 from required_documents
    where property_type = 'plot'
      and doc_type = 'approved_plan'
      and is_required = true
      and label = 'Approved layout / conversion order'
  ) then
    raise exception 'FAIL: plot approved_plan must be required and labeled "Approved layout / conversion order"';
  end if;
  select count(*) into v_cnt from required_documents where doc_type = 'khata_certificate' and is_required = false;
  if v_cnt <> 5 then raise exception 'FAIL: expected optional khata_certificate for all 5 property types, got %', v_cnt; end if;
  insert into _test_results (name) values ('required_documents checklist seeded per property_type (villa=6, plot=6 incl. Approved layout / conversion order, khata optional)');
  raise notice 'PASS: required_documents checklist seeded per property_type (villa=6, plot=6, khata optional)';

  -- TEST 3: Cannot publish with missing/unverified docs OR 0 docs (bypass closed)
  begin
    update properties set status = 'active' where id = v_apt_id;
    raise exception 'FAIL: villa published without verified docs!';
  exception when check_violation then
    raise notice 'PASS: villa blocked from active until all 6 docs verified';
  end;
  insert into _test_results (name) values ('property blocked from active until all required docs verified');

  delete from property_documents where property_id = v_zero_id;
  begin
    update properties set status = 'active' where id = v_zero_id;
    raise exception 'FAIL: property with 0 doc rows bypassed publish rule!';
  exception when check_violation then
    raise notice 'PASS: 0-doc bypass closed (cannot publish without required doc rows)';
  end;
  insert into _test_results (name) values ('0-doc publish bypass blocked');

  -- Verify all 6 docs for villa & all 6 docs for plot -> both publish cleanly!
  update property_documents set status = 'verified' where property_id = v_apt_id;
  update properties set status = 'active' where id = v_apt_id;

  update property_documents set status = 'verified' where property_id = v_plot_id;
  update properties set status = 'active' where id = v_plot_id;

  -- Verify 'rejected' property status works
  update properties set status = 'rejected' where id = v_zero_id;
  if (select status from properties where id = v_zero_id) <> 'rejected' then
    raise exception 'FAIL: rejected property status did not persist';
  end if;
  insert into _test_results (name) values ('villa (6/6), plot (6/6) publish cleanly and rejected status works');
  raise notice 'PASS: villa (6/6), plot (6/6) publish cleanly and rejected status works';

  -- TEST 4: properties.sold_at auto-set on sold/rented and cleared when reopened
  update properties set status = 'sold' where id = v_plot_id;
  if (select sold_at from properties where id = v_plot_id) is null then
    raise exception 'FAIL: sold_at was not stamped when status became sold';
  end if;
  update properties set status = 'active' where id = v_plot_id;
  if (select sold_at from properties where id = v_plot_id) is not null then
    raise exception 'FAIL: sold_at was not cleared when status left sold';
  end if;
  insert into _test_results (name) values ('properties.sold_at auto-stamped on sold/rented and cleared when reopened');
  raise notice 'PASS: properties.sold_at auto-stamped on sold/rented and cleared when reopened';

  -- Leads assigned to FA1 and FA2 (testing possession matching + notifications + stage history + deals!)
  insert into leads (id, customer_id, property_id, source, stage, listing_type, property_type, bhk, budget_min, budget_max, preferred_localities, possession, assigned_to) values
    (v_lead1_id, v_buyer1_id, v_apt_id, 'website',  'new', 'sale', 'villa', 3, 15000000, 19000000, array['Jakkur'], 'ready', v_fa1_id),
    (v_lead2_id, v_buyer2_id, v_apt_id, 'whatsapp', 'new', 'sale', 'villa', 3, 15000000, 19000000, array['Jakkur'], 'under_construction', v_fa2_id);

  -- TEST 5: Notifications trigger fired for new leads
  if (select count(*) from notifications where user_id = v_fa1_id and kind = 'new_lead') < 1 then
    raise exception 'FAIL: notification not created for FA1 new lead';
  end if;
  insert into _test_results (name) values ('notification trigger fires on new lead');
  raise notice 'PASS: notification trigger fires on new lead';

  -- Matches computed using possession scoring
  perform refresh_matches(v_lead1_id);
  perform refresh_matches(v_lead2_id);
  if (select score from matches where lead_id = v_lead1_id and property_id = v_apt_id) <> 100 then
    raise exception 'FAIL: expected score 100 for ready possession match';
  end if;
  if (select score from matches where lead_id = v_lead2_id and property_id = v_apt_id) <> 90 then
    raise exception 'FAIL: expected score 90 when possession mismatches';
  end if;
  insert into _test_results (name) values ('refresh_matches factors in leads.possession (100 vs 90)');
  raise notice 'PASS: refresh_matches factors in leads.possession (100 vs 90)';

  -- Lead notes on both leads
  insert into lead_activities (lead_id, kind, body) values
    (v_lead1_id, 'note', 'FA1 private note'),
    (v_lead2_id, 'note', 'FA2 private note');

  -- Appointments on both agents (and test double booking!)
  insert into appointments (property_id, lead_id, customer_id, assigned_to, scheduled_at, duration_minutes, status)
  values (v_apt_id, v_lead1_id, v_buyer1_id, v_fa1_id, now() + interval '1 day', 60, 'confirmed');

  insert into appointments (property_id, lead_id, customer_id, assigned_to, scheduled_at, duration_minutes, status)
  values (v_apt_id, v_lead2_id, v_buyer2_id, v_fa2_id, now() + interval '1 day', 60, 'confirmed');

  -- TEST 6: Notification trigger fired on appointment assigned
  if (select count(*) from notifications where user_id = v_fa1_id and kind = 'appointment_assigned') < 1 then
    raise exception 'FAIL: notification not created for FA1 appointment assigned';
  end if;
  insert into _test_results (name) values ('notification trigger fires on appointment assigned');
  raise notice 'PASS: notification trigger fires on appointment assigned';

  -- TEST 7: Employee cannot be double booked
  begin
    insert into appointments (property_id, lead_id, customer_id, assigned_to, scheduled_at, duration_minutes, status)
    values (v_apt_id, v_lead1_id, v_buyer1_id, v_fa1_id, now() + interval '1 day 30 minutes', 45, 'pending');
    raise exception 'FAIL: overlapping appointment was allowed!';
  exception when exclusion_violation then
    raise notice 'PASS: employee double booking blocked by EXCLUDE USING GIST';
  end;
  insert into _test_results (name) values ('employee double booking blocked');

  -- TEST 8: Stage history + automatic deal creation on closed_won
  update leads set stage = 'negotiation' where id = v_lead2_id;
  update leads set stage = 'closed_won'  where id = v_lead2_id;
  if (select count(*) from deals where lead_id = v_lead2_id and final_price = 18000000) <> 1 then
    raise exception 'FAIL: deals row not auto-created on closed_won with property price';
  end if;
  if ((report_overview(30)->'funnel'->>'negotiation')::int) < 1 then
    raise exception 'FAIL: report_overview funnel missed lead that REACHED negotiation before closing';
  end if;
  insert into _test_results (name) values ('deals auto-created on closed_won & report funnel counts reached stages');
  raise notice 'PASS: deals auto-created on closed_won & report funnel counts reached stages';

  -- TEST 9: activity_log stores old/new values + readable label, and is immutable
  update properties set price = 18500000 where id = v_apt_id;
  if not exists (
    select 1 from activity_log
    where entity_table = 'properties'
      and entity_id = v_apt_id
      and action = 'update'
      and label = 'Test 3 BHK Villa, Jakkur'
      and changes->'price'->>'old' = '18000000.00'
      and changes->'price'->>'new' = '18500000.00'
  ) then
    raise exception 'FAIL: activity_log missing old/new price diff or label';
  end if;
  begin
    update activity_log set label = 'tampered' where entity_id = v_apt_id;
    raise exception 'FAIL: activity_log UPDATE was allowed!';
  exception when insufficient_privilege then
    raise notice 'PASS: activity_log UPDATE blocked';
  end;
  begin
    delete from activity_log where entity_id = v_apt_id;
    raise exception 'FAIL: activity_log DELETE was allowed!';
  exception when insufficient_privilege then
    raise notice 'PASS: activity_log DELETE blocked';
  end;
  insert into _test_results (name) values ('activity_log captures old/new + label and is append-only');
  raise notice 'PASS: activity_log captures old/new + label and is append-only';

  -- TEST 10: Storage bucket config (size & MIME limits)
  if not exists (
    select 1 from storage.buckets
    where id = 'property-media' and public = true
      and file_size_limit = 10485760 and array_length(allowed_mime_types, 1) >= 3
  ) then
    raise exception 'FAIL: property-media bucket config missing limits';
  end if;
  if not exists (
    select 1 from storage.buckets
    where id = 'property-documents' and public = false
      and file_size_limit = 15728640 and array_length(allowed_mime_types, 1) >= 3
  ) then
    raise exception 'FAIL: property-documents bucket config missing limits';
  end if;
  insert into _test_results (name) values ('storage buckets enforce public/private, size, and MIME limits');
  raise notice 'PASS: storage buckets enforce public/private, size, and MIME limits';
end $$;

-- =====================================================================
-- RLS TESTS AS REAL DATABASE ROLES
-- =====================================================================

-- TEST 11: Anon sees public views with ZERO owner details, and cannot read base tables
select pg_temp.set_actor(null, 'anon');
do $$
declare
  v_cols text[];
  v_cnt integer;
begin
  select array_agg(column_name::text) into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'public_properties';

  if v_cols && array['owner_id','owner_name','owner_phone','owner_email','address','assigned_to','created_by'] then
    raise exception 'FAIL: public_properties exposes forbidden columns: %', v_cols;
  end if;

  select count(*) into v_cnt from public_properties;
  if v_cnt < 1 then
    raise exception 'FAIL: anon should see active public_properties';
  end if;

  -- Must NOT expose rejected property
  if exists (select 1 from public_properties where id = '00000000-0000-0000-0000-000000000303') then
    raise exception 'FAIL: public_properties leaked rejected property';
  end if;

  -- Anon cannot read private tables
  begin
    perform count(*) from properties;
    raise exception 'FAIL: anon read properties base table!';
  exception when insufficient_privilege then
    raise notice 'PASS: anon blocked from base tables';
  end;

  -- Anon cannot execute internal RPCs
  begin
    perform dashboard_summary(30);
    raise exception 'FAIL: anon executed dashboard_summary!';
  exception when insufficient_privilege then
    raise notice 'PASS: anon blocked from dashboard_summary()';
  end;
end $$;
select pg_temp.as_admin();
insert into _test_results (name) values ('public views expose zero owner details and anon is blocked from base tables/RPCs');

-- TEST 12: User with NO role sees nothing across modules
select pg_temp.set_actor('00000000-0000-0000-0000-000000000106', 'authenticated');
do $$
begin
  if (select count(*) from properties) <> 0
     or (select count(*) from leads) <> 0
     or (select count(*) from customers) <> 0
     or (select count(*) from appointments) <> 0
     or (select count(*) from activity_log) <> 0
     or (select count(*) from deals) <> 0
     or (select count(*) from matches) <> 0 then
    raise exception 'FAIL: user with no role saw business data!';
  end if;
  if (select count(*) from global_search('Jakkur')) <> 0 then
    raise exception 'FAIL: user with no role got global_search results!';
  end if;
  raise notice 'PASS: user with no role sees zero rows everywhere';
end $$;
select pg_temp.as_admin();
insert into _test_results (name) values ('user with no role sees nothing');

-- TEST 13: Role without permission cannot read or write a module
select pg_temp.set_actor('00000000-0000-0000-0000-000000000102', 'authenticated'); -- Sales manager (no activity_log, no settings, no users_roles)
do $$
begin
  if (select count(*) from activity_log) <> 0 then
    raise exception 'FAIL: Sales manager read activity_log without permission!';
  end if;
  if (select count(*) from app_settings) <> 0 then
    raise exception 'FAIL: Sales manager read app_settings without permission!';
  end if;
  begin
    insert into app_settings (key, value) values ('hack', 'true');
    raise exception 'FAIL: Sales manager wrote app_settings without permission!';
  exception when insufficient_privilege then
    raise notice 'PASS: Sales manager blocked from writing app_settings';
  end;
  begin
    perform set_role_permissions((select id from roles where name = 'Field agent'), '[]'::jsonb);
    raise exception 'FAIL: Sales manager called set_role_permissions!';
  exception when insufficient_privilege then
    raise notice 'PASS: Sales manager blocked from set_role_permissions()';
  end;
  raise notice 'PASS: role without permission cannot read or write restricted module';
end $$;
select pg_temp.as_admin();
insert into _test_results (name) values ('role without permission cannot read or write restricted module');

-- TEST 14: Field agent sees ONLY their own leads, timeline notes, matches, and appointments
select pg_temp.set_actor('00000000-0000-0000-0000-000000000104', 'authenticated'); -- FA1
do $$
declare
  v_lead_ids uuid[];
  v_note_bodies text[];
  v_match_leads uuid[];
  v_appt_agents uuid[];
  v_att_cnt integer;
begin
  select array_agg(id) into v_lead_ids from leads;
  if v_lead_ids <> array['00000000-0000-0000-0000-000000000401'::uuid] then
    raise exception 'FAIL: FA1 saw wrong leads: %', v_lead_ids;
  end if;

  select array_agg(body) into v_note_bodies from lead_activities where kind = 'note';
  if v_note_bodies <> array['FA1 private note'] then
    raise exception 'FAIL: FA1 saw other agent timeline notes: %', v_note_bodies;
  end if;

  select array_agg(distinct lead_id) into v_match_leads from matches;
  if v_match_leads <> array['00000000-0000-0000-0000-000000000401'::uuid] then
    raise exception 'FAIL: FA1 saw other agent matches: %', v_match_leads;
  end if;

  select array_agg(distinct assigned_to) into v_appt_agents from appointments;
  if v_appt_agents <> array['00000000-0000-0000-0000-000000000104'::uuid] then
    raise exception 'FAIL: FA1 saw other agent appointments: %', v_appt_agents;
  end if;

  -- Notifications: FA1 can see own, zero from FA2, and mark own read
  if exists (select 1 from notifications where user_id <> '00000000-0000-0000-0000-000000000104') then
    raise exception 'FAIL: FA1 saw another user notifications!';
  end if;
  update notifications set is_read = true where user_id = '00000000-0000-0000-0000-000000000104';

  -- Attendance: cannot write directly, CAN check_in() and check_out()
  begin
    insert into attendance (user_id, status) values ('00000000-0000-0000-0000-000000000104', 'present');
    raise exception 'FAIL: FA1 inserted directly into attendance!';
  exception when insufficient_privilege then
    raise notice 'PASS: direct attendance write blocked';
  end;
  perform check_in('Starting site visits');
  perform check_out('Done for the day');
  select count(*) into v_att_cnt from attendance where user_id = '00000000-0000-0000-0000-000000000104' and checked_out_at is not null;
  if v_att_cnt <> 1 then
    raise exception 'FAIL: check_in/check_out did not persist attendance row';
  end if;

  -- Self role change blocked
  begin
    update profiles set role_id = (select id from roles where name = 'Super admin')
     where id = '00000000-0000-0000-0000-000000000104';
    raise exception 'FAIL: FA1 changed their own role!';
  exception when insufficient_privilege then
    raise notice 'PASS: FA1 blocked from changing own role';
  end;

  raise notice 'PASS: field agent isolated to own leads, notes, matches, appointments, notifications, and attendance RPCs';
end $$;
select pg_temp.as_admin();
insert into _test_results (name) values ('field agent sees only own leads, notes, matches, appointments & notifications');

-- TEST 15: Even Super admin cannot change their OWN role
select pg_temp.set_actor('00000000-0000-0000-0000-000000000101', 'authenticated');
do $$
declare
  v_series_cnt integer;
  v_summary jsonb;
  v_perf_cnt integer;
  v_vq_cnt integer;
  v_co_cnt integer;
  v_att_sum jsonb;
  v_search_cnt integer;
begin
  begin
    update profiles set status = 'suspended' where id = '00000000-0000-0000-0000-000000000101';
    raise exception 'FAIL: Super admin changed their own status!';
  exception when insufficient_privilege then
    raise notice 'PASS: even Super admin blocked from changing own role/status';
  end;

  -- Verify dashboard_series returns zero-filled daily rows (30 rows for 30 days)
  select count(*) into v_series_cnt from dashboard_series(30);
  if v_series_cnt <> 30 then
    raise exception 'FAIL: expected 30 rows from dashboard_series(30), got %', v_series_cnt;
  end if;

  v_summary := dashboard_summary(30);
  if (v_summary->'closed_deals'->>'total')::int < 1 then
    raise exception 'FAIL: dashboard_summary closed_deals mismatch: %', v_summary;
  end if;

  -- Verify views & attendance_summary & global_search
  select count(*) into v_perf_cnt from employee_performance;
  select count(*) into v_vq_cnt from verification_queue;
  select count(*) into v_co_cnt from customer_overview;
  v_att_sum := attendance_summary();
  select count(*) into v_search_cnt from global_search('Jakkur');

  if v_perf_cnt < 1 or v_co_cnt < 1 or v_search_cnt < 1 or (v_att_sum->>'present')::int < 1 then
    raise exception 'FAIL: summary/views/search returned unexpected empty data (perf=%, vq=%, co=%, search=%, att=%)',
      v_perf_cnt, v_vq_cnt, v_co_cnt, v_search_cnt, v_att_sum;
  end if;

  -- schedule_visit() works and sets match status to visit_booked
  perform schedule_visit(
    (select id from matches where lead_id = '00000000-0000-0000-0000-000000000401' limit 1),
    now() + interval '2 days',
    '00000000-0000-0000-0000-000000000104',
    45,
    'Scheduled via match'
  );
  if (select status from matches where lead_id = '00000000-0000-0000-0000-000000000401' limit 1) <> 'visit_booked' then
    raise exception 'FAIL: schedule_visit did not mark match visit_booked';
  end if;

  raise notice 'PASS: super admin self-guard, dashboard_series(30)=30 rows, views, attendance_summary, global_search, schedule_visit all passed';
end $$;
select pg_temp.as_admin();
insert into _test_results (name) values ('super admin self-guard, RPCs, views, search, and schedule_visit verified');

-- Final summary
do $$
declare r record;
begin
  raise notice '========================================';
  raise notice 'ALL % DATABASE TEST GROUPS PASSED', (select count(*) from _test_results);
  raise notice '========================================';
  for r in select seq, name from _test_results order by seq loop
    raise notice '  [%] %', r.seq, r.name;
  end loop;
end $$;

rollback;
