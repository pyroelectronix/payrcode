\set ON_ERROR_STOP on
\set QUIET on
create schema t; grant usage on schema t to public;
create function t.check(name text, ok boolean) returns void language plpgsql as
$$ begin raise notice 'RESULT|%|%', case when coalesce(ok,false) then 'ok' else 'FAIL' end, name; end $$;
grant execute on function t.check(text, boolean) to public;

-- fixed ids
\set A '00000000-0000-4000-8000-00000000000a'
\set J '00000000-0000-4000-8000-00000000000b'
\set K '00000000-0000-4000-8000-00000000000c'
\set D '00000000-0000-4000-8000-00000000000d'
\set X '00000000-0000-4000-8000-00000000000e'

insert into auth.users (id, email) values (:'A','a@t'), (:'J','j@t'), (:'K','k@t'), (:'D','d@t'), (:'X','x@t');
set role service_role;
insert into public.inspectors (id, auth_user_id, badge_no, full_name, email, role, status) values
  ('10000000-0000-4000-8000-000000000001', :'A', 'ADM', 'Admin', 'a@t', 'admin', 'active'),
  ('10000000-0000-4000-8000-000000000002', :'J', 'JJ',  'Juan',  'j@t', 'inspector', 'active'),
  ('10000000-0000-4000-8000-000000000003', :'K', 'KK',  'Karla', 'k@t', 'inspector', 'active'),
  ('10000000-0000-4000-8000-000000000004', :'D', 'DD',  'Dee',   'd@t', 'inspector', 'disabled');
insert into public.inspections (inspector_id, establishment, occupancy, inputs, results) values
  ('10000000-0000-4000-8000-000000000002', 'Juan school', 'educational', '{}', '{}'),
  ('10000000-0000-4000-8000-000000000003', 'Karla mall',  'mercantile',  '{}', '{}');
reset role;

-- ===== anonymous (public key only) =====
begin; set local role anon;
do $$ begin
  begin perform 1 from public.inspectors; perform t.check('anon cannot read inspectors', false);
  exception when insufficient_privilege then perform t.check('anon cannot read inspectors', true); end;
  begin perform 1 from public.inspections; perform t.check('anon cannot read inspections', false);
  exception when insufficient_privilege then perform t.check('anon cannot read inspections', true); end;
  begin perform 1 from public.auth_attempts; perform t.check('anon cannot read auth_attempts', false);
  exception when insufficient_privilege then perform t.check('anon cannot read auth_attempts', true); end;
  begin perform public.is_admin(); perform t.check('anon cannot call is_admin()', false);
  exception when insufficient_privilege then perform t.check('anon cannot call is_admin()', true); end;
end $$;
commit;

-- ===== Juan: a normal inspector =====
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'J', true);
select t.check('inspector sees only own profile', (select count(*) from public.inspectors) = 1);
select t.check('inspector sees only own inspections', (select count(*) from public.inspections) = 1 and (select establishment from public.inspections) = 'Juan school');
select t.check('is_admin() false for inspector', public.is_admin() = false);
insert into public.inspections (inspector_id, establishment, occupancy, inputs, results)
  values ('10000000-0000-4000-8000-000000000002', 'New place', 'business', '{"a":1}', '{"b":2}');
select t.check('inspector can save own inspection', (select count(*) from public.inspections) = 2);
do $$ declare n int; begin
  begin insert into public.inspections (inspector_id, establishment, occupancy, inputs, results)
    values ('10000000-0000-4000-8000-000000000003', 'Spoofed', 'business', '{}', '{}');
    perform t.check('inspector cannot save a record as someone else', false);
  exception when insufficient_privilege then perform t.check('inspector cannot save a record as someone else', true); end;
  update public.inspections set establishment = 'hacked' where establishment = 'Karla mall'; get diagnostics n = row_count;
  perform t.check('inspector cannot edit another inspector''s record', n = 0);
  delete from public.inspections where establishment = 'Karla mall'; get diagnostics n = row_count;
  perform t.check('inspector cannot delete another inspector''s record', n = 0);
  update public.inspectors set role = 'admin' where badge_no = 'JJ'; get diagnostics n = row_count;
  perform t.check('inspector cannot promote self to admin', n = 0);
  update public.inspectors set status = 'active', auth_user_id = null where badge_no = 'JJ'; get diagnostics n = row_count;
  perform t.check('inspector cannot edit own roster row', n = 0);
  begin insert into public.inspectors (badge_no, full_name, email) values ('NEW', 'Mallory', 'm@t');
    perform t.check('inspector cannot register people', false);
  exception when insufficient_privilege then perform t.check('inspector cannot register people', true); end;
  delete from public.inspectors where badge_no = 'KK'; get diagnostics n = row_count;
  perform t.check('inspector cannot delete roster rows', n = 0);
  begin insert into public.auth_attempts (ident, ip) values ('x','y'); perform t.check('inspector cannot write auth_attempts', false);
  exception when insufficient_privilege then perform t.check('inspector cannot write auth_attempts', true); end;
  perform t.check('inspector cannot read auth_attempts', (select count(*) from public.auth_attempts) = 0);
end $$;
select public.touch_login();
select t.check('touch_login stamps own row', (select last_login is not null from public.inspectors where badge_no = 'JJ'));
update public.inspections set establishment = 'Juan school v2' where establishment = 'Juan school';
select t.check('inspector can edit own record + updated_at trigger moves forward',
  (select updated_at > created_at from public.inspections where establishment = 'Juan school v2'));
delete from public.inspections where establishment = 'New place';
select t.check('inspector can delete own record', (select count(*) from public.inspections) = 1);
rollback;

-- ===== Admin =====
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A', true);
select t.check('admin sees every inspector', (select count(*) from public.inspectors) = 4);
select t.check('admin sees every inspection', (select count(*) from public.inspections) = 2);
select t.check('is_admin() true for admin', public.is_admin());
insert into public.inspectors (badge_no, full_name, email) values ('NEW1', 'New Person', 'new@t');
select t.check('admin can register an inspector', (select count(*) from public.inspectors) = 5);
update public.inspectors set status = 'disabled' where badge_no = 'JJ';
select t.check('admin can disable an inspector', (select status from public.inspectors where badge_no = 'JJ') = 'disabled');
update public.inspectors set role = 'admin' where badge_no = 'KK';
select t.check('admin can promote', (select role from public.inspectors where badge_no = 'KK') = 'admin');
delete from public.inspectors where badge_no = 'NEW1';
select t.check('admin can remove a registration', (select count(*) from public.inspectors where badge_no = 'NEW1') = 0);
do $$ declare n int; begin
  update public.inspections set establishment = 'admin edit' where establishment = 'Karla mall'; get diagnostics n = row_count;
  perform t.check('admin cannot edit inspectors'' records (read-only oversight)', n = 0);
  begin insert into public.inspections (inspector_id, establishment, occupancy, inputs, results)
    values ('10000000-0000-4000-8000-000000000003', 'Spoof', 'business', '{}', '{}');
    perform t.check('admin cannot create records in another inspector''s name', false);
  exception when insufficient_privilege then perform t.check('admin cannot create records in another inspector''s name', true); end;
  begin insert into public.inspectors (badge_no, full_name, email) values ('UP', 'Upper', 'UP@T');
    perform t.check('email must be lowercase', false);
  exception when check_violation then perform t.check('email must be lowercase', true); end;
  begin insert into public.inspectors (badge_no, full_name, email, role) values ('R', 'R', 'r@t', 'superuser');
    perform t.check('role is restricted to inspector/admin', false);
  exception when check_violation then perform t.check('role is restricted to inspector/admin', true); end;
  begin insert into public.inspectors (badge_no, full_name, email) values ('JJ', 'Dup', 'dup@t');
    perform t.check('badge numbers are unique', false);
  exception when unique_violation then perform t.check('badge numbers are unique', true); end;
end $$;
rollback;

-- ===== Disabled inspector (valid login, but switched off) =====
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'D', true);
select t.check('disabled user can still read own row (so the app can tell them)', (select count(*) from public.inspectors) = 1);
select t.check('disabled user sees no inspections', (select count(*) from public.inspections) = 0);
do $$ begin
  begin insert into public.inspections (inspector_id, establishment, occupancy, inputs, results)
    values ('10000000-0000-4000-8000-000000000004', 'x', 'business', '{}', '{}');
    perform t.check('disabled user cannot save', false);
  exception when insufficient_privilege then perform t.check('disabled user cannot save', true); end;
end $$;
rollback;

-- ===== Authenticated stranger (e.g. self-signed-up auth user with no roster row) =====
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'X', true);
select t.check('stranger sees no inspectors', (select count(*) from public.inspectors) = 0);
select t.check('stranger sees no inspections', (select count(*) from public.inspections) = 0);
do $$ begin
  begin insert into public.inspections (inspector_id, establishment, occupancy, inputs, results)
    values ('10000000-0000-4000-8000-000000000002', 'x', 'business', '{}', '{}');
    perform t.check('stranger cannot save', false);
  exception when insufficient_privilege then perform t.check('stranger cannot save', true); end;
end $$;
rollback;

-- ===== cascade / link behaviour =====
set role service_role;
delete from auth.users where id = :'J';
select t.check('deleting the auth user clears the link but keeps the roster row and records',
  (select auth_user_id is null from public.inspectors where badge_no = 'JJ') and (select count(*) from public.inspections where establishment = 'Juan school') = 1);
reset role;

