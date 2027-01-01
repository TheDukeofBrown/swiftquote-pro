-- Run on a throwaway copy of the database only. Every line must say ok.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
create schema if not exists t; grant usage on schema t to public;
create or replace function t.ok(c boolean, label text) returns text language plpgsql as $$ begin if c is distinct from true then raise exception 'FAILED: %', label; end if; return 'ok  '||label; end $$;
create or replace function t.refused(cmd text, label text) returns text language plpgsql as $$
begin begin execute cmd; exception when others then return 'ok  '||label||'  ['||sqlerrm||']'; end; raise exception 'NOT REFUSED: %', label; end $$;
grant execute on all functions in schema t to public;

insert into auth.users(id,email,raw_user_meta_data,created_at) values
 ('00000000-0000-0000-0000-00000000000a','a@t.test','{"terms_version":"2027-01"}','2027-01-01 09:00Z'),
 ('00000000-0000-0000-0000-00000000000b','b@t.test','{}',now()),('00000000-0000-0000-0000-00000000000d','boss@t.test',null,now());
insert into companies(id,user_id,business_name,trade,address) values
 ('a0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000a','Alpha Roofing','roofer','1 Fore St'),
 ('b0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000b','Bravo Plumbing','plumber','2 Fore St'),
 ('d0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000d','Boss Ltd','builder','3 Fore St');
insert into admin_users(user_id,role) values ('00000000-0000-0000-0000-00000000000d','super_admin');
update subscriptions set trial_ends_at=now()+interval '9 days', stripe_customer_id='cus_'||left(company_id::text,1);

select t.ok((select (version,agreed_at)=('2027-01','2027-01-01 09:00Z'::timestamptz) from terms_agreements where company_id::text like 'a%'),'terms: version and sign-up time are kept');
select t.ok((select count(*) from terms_agreements)=1,'terms: nothing recorded for someone who never ticked');

create function t.fill(co uuid) returns void language plpgsql as $$ declare q uuid; begin
 insert into customers(company_id,name,email) values (co,'Mrs Harris','h@t.test');
 for i in 1..3 loop
  insert into quotes(company_id,reference,customer_name,customer_email,job_address,status,subtotal,vat_amount,total) values (co,'','Mrs Harris','h@t.test','1 Hill','draft',100,0,100) returning id into q;
  insert into quote_items(quote_id,description,item_type,quantity,unit_price,line_total,sort_order) values (q,'Work','labour',1,100,100,0);
  insert into quote_tokens(quote_id) values (q);
  insert into rate_limit_counters(key,window_start,count) select 'token:'||token,now(),1 from quote_tokens where quote_id=q;
  insert into quote_events(company_id,quote_id,event_type) values (co,q,'viewed');
  insert into email_events(company_id,quote_id,provider,to_email,subject,status) values (co,q,'resend','h@t.test','Quote','sent');
  insert into quote_payments(quote_id,company_id,stage_label,amount,status) values (q,co,'Booking',10,'paid');
  update quotes set status='accepted',accepted_at=now() where id=q;
  insert into jobs(quote_id,company_id,finished_at) values (q,co,now());
 end loop;
 insert into rate_limit_counters(key,window_start,count) values ('notes_to_quote:'||co,now(),1);
end $$;
select t.fill('a0000000-0000-0000-0000-000000000000'); select t.fill('b0000000-0000-0000-0000-000000000000');

set role authenticated; set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select make_invoice(id) is not null from quotes;
select issue_invoice(id) like 'INV%' from invoices where quote_id in (select id from quotes order by reference limit 2);
select cancel_invoice(id) from invoices where reference='INV-0002';
select t.ok((select count(*) from terms_agreements)=1,'terms: a firm sees its own agreement');
select t.refused($$insert into terms_agreements(company_id,user_id,version,agreed_at) values ('a0000000-0000-0000-0000-000000000000',auth.uid(),'x',now())$$,'terms: the browser cannot write one');
select t.refused($$select close_company('b0000000-0000-0000-0000-000000000000','owner')$$,'closing: a firm cannot call it for another firm');
select t.refused($$select close_company('a0000000-0000-0000-0000-000000000000','owner')$$,'closing: nor for itself, only the server can');
select t.refused($$select * from account_closures$$,'closing: a firm cannot read the closure list');
select t.refused($$select admin_request_close_company('b0000000-0000-0000-0000-000000000000',' bravo  PLUMBING ')$$,'closing: a firm cannot act as admin');
-- Even if the switch could be set from outside, row rules still hide these tables from a delete.
select set_config('quoteproper.closing_company','a0000000-0000-0000-0000-000000000000',false) is not null;
select t.refused($$delete from invoices$$,'closing: setting the switch by hand does not open invoices');
with d as (delete from quote_events returning 1) select t.ok((select count(*) from d)=0,'closing: nor history');
select set_config('quoteproper.closing_company','',false) is not null;
reset role; set role anon; set request.jwt.claim.sub='';
select t.refused($$select close_company('a0000000-0000-0000-0000-000000000000','owner')$$,'signed-out: cannot close');
select t.refused($$select * from terms_agreements$$,'signed-out: cannot read agreements');
select t.refused($$select admin_request_close_company('b0000000-0000-0000-0000-000000000000',' bravo  PLUMBING ')$$,'signed-out: cannot act as admin');
reset role;
select t.refused($$delete from quote_events$$,'history is still locked before closing');
select t.refused($$delete from invoices where status<>'draft'$$,'sent invoices are still locked before closing');

create function t.left_for(co uuid) returns bigint language plpgsql as $$ declare n bigint:=0; c bigint; r record; begin
 for r in select table_name from information_schema.columns where table_schema='public' and column_name='company_id' and table_name in (select tablename from pg_tables where schemaname='public') loop
  execute format('select count(*) from public.%I where company_id=$1',r.table_name) into c using co; n:=n+c; end loop; return n; end $$;
create table t.before as select t.left_for('b0000000-0000-0000-0000-000000000000') b, (select count(*) from quote_items) i, (select count(*) from quote_tokens) k, (select count(*) from rate_limit_counters) r;

set role service_role;
select t.refused($$select close_company('d0000000-0000-0000-0000-000000000000','owner')$$,'closing: an admin''s own account is refused');
select t.refused($$select close_company(gen_random_uuid(),'owner')$$,'closing: unknown company is refused');
select t.refused($$select close_company('a0000000-0000-0000-0000-000000000000','someone')$$,'closing: a failure at the last step is reported');
reset role;
select t.ok(t.left_for('a0000000-0000-0000-0000-000000000000')>20 and exists(select 1 from auth.users where email='a@t.test'),'closing: and that failure deleted nothing');
set role service_role;
create temp table done as select close_company('a0000000-0000-0000-0000-000000000000','owner') j;
select t.ok((select j->>'user_id' from done)='00000000-0000-0000-0000-00000000000a','closing: works, with a sent, a cancelled and a draft invoice');
reset role;
select t.ok(t.left_for('a0000000-0000-0000-0000-000000000000')=0 and not exists(select 1 from companies where id::text like 'a%'),'closing: nothing is left in any table');
select t.ok(not exists(select 1 from auth.users where email='a@t.test'),'closing: the sign-in is gone');
select t.ok((select count(*) from quote_items)=(select i-3 from t.before) and (select count(*) from quote_tokens)=(select k-3 from t.before) and (select count(*) from rate_limit_counters)=(select r-4 from t.before),'closing: lines, links and use counters went too');
select t.ok(t.left_for('b0000000-0000-0000-0000-000000000000')=(select b from t.before),'closing: the other firm lost nothing');
select t.ok((select (closed_by,stripe_customer_id,files_removed)=('owner','cus_a',false) from account_closures),'closing: only the date, who and the Stripe number are kept');
select t.refused($$delete from quote_events$$,'history is locked again after closing');
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000d';
select t.refused($$select admin_request_close_company('b0000000-0000-0000-0000-000000000000','Alpha Roofing')$$,'closing: the wrong name is refused');
select admin_request_close_company('b0000000-0000-0000-0000-000000000000',' bravo  PLUMBING ');
reset role;
select t.ok((select count(*) from admin_audit_log where action='close_company')=1,'closing: the super admin''s request is written down');
update admin_users set role='admin';
set role authenticated; select t.refused($$select admin_request_close_company('b0000000-0000-0000-0000-000000000000',' bravo  PLUMBING ')$$,'closing: an ordinary admin is refused'); reset role;

set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b';
insert into quotes(id,company_id,reference,customer_name,status,subtotal,vat_amount,total) values ('e0000000-0000-0000-0000-000000000000','b0000000-0000-0000-0000-000000000000','','Jo','draft',5,0,5);
select t.ok((select valid_until is null from quotes where id::text like 'e0%'),'dates: a draft has no end date');
update companies set quote_valid_days=60;
update quotes set status='sent',sent_at='2027-06-30 23:30Z' where id::text like 'e0%';
select t.ok((select valid_until from quotes where id::text like 'e0%')='2027-08-30','dates: 60 days from the UK day it was sent, in summer time');
reset role; insert into quote_tokens(quote_id,token) values ('e0000000-0000-0000-0000-000000000000','e1000000-0000-0000-0000-000000000000');
select t.ok((select expires_at from quote_tokens where quote_id::text like 'e0%')='2027-08-30 23:00Z','dates: the link lasts to the end of the last day');
set role authenticated;
update quotes set status='viewed',viewed_at=now() where id::text like 'e0%';
select t.ok((select valid_until from quotes where id::text like 'e0%')='2027-08-30','dates: opening it does not move the date');
update quotes set status='sent',sent_at='2027-09-10 10:00Z' where id::text like 'e0%';
select t.ok((select valid_until from quotes where id::text like 'e0%')='2027-11-09','dates: sending again starts it again');
select t.ok((select expires_at from quote_tokens where quote_id::text like 'e0%')='2027-11-10 00:00Z','dates: and the customer''s old link keeps working');
update quotes set valid_until='2027-12-01' where id::text like 'e0%';
select t.ok((select expires_at from quote_tokens where quote_id::text like 'e0%')='2027-12-02 00:00Z','dates: giving more time by hand works too');
update companies set quote_valid_days=null;
update quotes set status='sent',sent_at='2027-12-10 10:00Z' where id::text like 'e0%';
select t.ok((select valid_until is null from quotes where id::text like 'e0%') and (select expires_at from quote_tokens where quote_id::text like 'e0%')='2027-12-02 00:00Z','dates: a firm can have no end date');
select t.refused($$update companies set quote_valid_days=0$$,'dates: 0 days is refused');
select t.refused($$update companies set quote_valid_days=900$$,'dates: 900 days is refused');
