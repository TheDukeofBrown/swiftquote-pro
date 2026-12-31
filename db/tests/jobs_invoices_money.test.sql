-- Run on a throwaway copy of the database only. Every line must say ok.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
create schema if not exists t; grant usage on schema t to public;
create or replace function t.ok(c boolean, label text) returns text language plpgsql as $$ begin if c is distinct from true then raise exception 'FAILED: %', label; end if; return 'ok  '||label; end $$;
create or replace function t.refused(cmd text, label text) returns text language plpgsql as $$
begin begin execute cmd; exception when others then return 'ok  '||label||'  ['||sqlerrm||']'; end; raise exception 'NOT REFUSED: %', label; end $$;
-- An update or delete that row rules hide touches nothing.
create or replace function t.untouched(cmd text, label text) returns text language plpgsql as $$
declare n int; begin begin execute cmd; get diagnostics n = row_count; exception when others then return 'ok  '||label||'  ['||sqlerrm||']'; end;
if n <> 0 then raise exception 'CHANGED % ROWS: %', n, label; end if; return 'ok  '||label; end $$;
grant execute on all functions in schema t to public;

insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','a@t.test'),('00000000-0000-0000-0000-00000000000b','b@t.test'),('00000000-0000-0000-0000-00000000000c','c@t.test');
insert into companies(id,user_id,business_name,trade,vat_registered,vat_rate) values
 ('a0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000a','Alpha Roofing','roofer',true,20),
 ('b0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000b','Bravo Plumbing','plumber',false,20),
 ('c0000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000000c','Closed Ltd','builder',false,20);
update subscriptions set trial_ends_at = now()+interval '9 days', status='trialing' where company_id::text like 'a%' or company_id::text like 'b%';
insert into subscriptions(company_id,status,trial_ends_at) select id,'trialing',now()+interval '9 days' from companies c where not exists (select 1 from subscriptions s where s.company_id=c.id);

create or replace function t.quote(co uuid, st quote_status, net numeric, vat numeric, sent timestamptz default null) returns uuid language plpgsql as $$
declare v uuid; begin
 insert into quotes(company_id,reference,customer_name,job_address,status,subtotal,vat_amount,total,sent_at) values (co,'','Mrs Harris','1 Cliff Road, Torquay',st,net,vat,net+vat,sent) returning id into v;
 insert into quote_items(quote_id,description,item_type,quantity,unit_price,line_total,sort_order) values (v,'Slipped slates','labour',1,net-10,net-10,0),(v,'Ridge','material',2,5,10,1);
 return v; end $$;
create table t.ids(k text primary key, id uuid); grant select on t.ids to public;
insert into t.ids select 'draft', t.quote('a0000000-0000-0000-0000-000000000000','draft',100,20);
insert into t.ids select 'fresh', t.quote('a0000000-0000-0000-0000-000000000000','sent',200,40, now()-interval '1 day');
insert into t.ids select 'quiet', t.quote('a0000000-0000-0000-0000-000000000000','viewed',300,60, now()-interval '4 days');
insert into t.ids select 'won', t.quote('a0000000-0000-0000-0000-000000000000','accepted',1550,310, now()-interval '9 days');
insert into t.ids select 'dep', t.quote('a0000000-0000-0000-0000-000000000000','accepted',1000,200, now()-interval '9 days');
insert into t.ids select 'bnovat', t.quote('b0000000-0000-0000-0000-000000000000','accepted',420.55,0, now()-interval '9 days');
insert into t.ids select 'closed', t.quote('c0000000-0000-0000-0000-000000000000','accepted',500,0, now()-interval '9 days');
insert into quote_payments(quote_id,company_id,stage_label,amount,status,paid_at) select id,'a0000000-0000-0000-0000-000000000000','Booking',300,'paid',now() from t.ids where k='dep';
insert into quote_payments(quote_id,company_id,stage_label,amount,status) select id,'a0000000-0000-0000-0000-000000000000','Stage 2',50,'pending' from t.ids where k='dep';

set role authenticated; set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select t.ok((select count(*) from job_board)=5,'firm A sees only its 5 jobs');
select t.ok((select needs_chase from job_board where quote_id=(select id from t.ids where k='quiet')),'4-day-old quote needs chasing');
select t.ok(not (select needs_chase from job_board where quote_id=(select id from t.ids where k='fresh')),'1-day-old quote does not');
insert into jobs(quote_id,company_id,last_chased_at) select id,'a0000000-0000-0000-0000-000000000000',now() from t.ids where k='quiet';
select t.ok(not (select needs_chase from job_board where quote_id=(select id from t.ids where k='quiet')),'chasing it clears the flag');
select t.refused($$insert into jobs(quote_id,company_id,start_date) select id,'a0000000-0000-0000-0000-000000000000','2027-01-05' from t.ids where k='fresh'$$,'cannot book a job nobody accepted');
select t.refused($$insert into jobs(quote_id,company_id) select id,'a0000000-0000-0000-0000-000000000000' from t.ids where k='bnovat'$$,'cannot attach a job to another firm''s quote');
select t.refused($$select make_invoice(id) from t.ids where k='won'$$,'cannot invoice an unfinished job');
insert into jobs(quote_id,company_id,start_date,days,finished_at) select id,'a0000000-0000-0000-0000-000000000000','2027-01-05',2,now() from t.ids where k in ('won','dep');
select t.ok((money_summary()->>'finished')::numeric=1860+1200,'finished, not invoiced adds up');
select make_invoice(id) is not null from t.ids where k='won';
select t.ok((select make_invoice(id) from t.ids where k='won')=(select id from invoices where quote_id=(select id from t.ids where k='won')),'asking twice gives the same invoice');
select t.ok((select (subtotal,vat_amount,total,amount_paid,balance,vat_rate)=(1550,310,1860,0,1860,20) from invoices),'invoice matches its quote to the penny, with VAT');
select t.ok((select sum(line_total) from invoice_items)=1550,'invoice lines match');
select t.refused($$select issue_invoice(id) from invoices$$,'needs a business address');
update companies set address='1 Fore Street, Torquay';
select t.refused($$select issue_invoice(id) from invoices$$,'VAT firm needs a VAT number');
update companies set vat_number='GB123456789';
select t.refused($$update invoices set total=1$$,'browser cannot write invoices directly');
select t.refused($$insert into invoice_items(invoice_id,description,quantity,unit_price,line_total) select id,'x',1,1,1 from invoices$$,'browser cannot add invoice lines');
select t.refused($$select * from invoice_counters$$,'browser cannot see the counter');
select t.refused($$select own_invoice_for_update(id) from invoices$$,'inner function is not callable');
select update_invoice_draft(id,'Mrs A Harris','h@t.test','2 Hill Street, Torquay',current_date+30,null) from invoices;
select t.ok(issue_invoice(id)='INV-0001','first invoice is INV-0001') from invoices;
select t.ok(issue_invoice(id)='INV-0001','issuing twice keeps the number') from invoices;
select t.ok((select vat_number='GB123456789' and business_address='1 Fore Street, Torquay' and customer_name='Mrs A Harris' and due_date=current_date+30 from invoices),'details are saved on the invoice');
select t.refused($$select update_invoice_draft(id,'x',null,'x',current_date,null) from invoices$$,'sent invoice cannot be edited');
select t.refused($$update quotes set total=5 where id=(select id from t.ids where k='won')$$,'invoiced quote cannot be changed');
select t.refused($$delete from quotes where id=(select id from t.ids where k='won')$$,'invoiced quote cannot be deleted');
select t.refused($$update quote_items set line_total=5 where quote_id=(select id from t.ids where k='won')$$,'invoiced quote lines cannot be changed');
select t.refused($$update jobs set finished_at=null where quote_id=(select id from t.ids where k='won')$$,'invoiced job stays finished');
select make_invoice(id) is not null from t.ids where k='dep';
select t.ok(issue_invoice(id)='INV-0002','next number follows on') from invoices where status='draft';
select t.ok((select (total,amount_paid,balance)=(1200,300,900) from invoices where reference='INV-0002'),'paid deposit comes off, unpaid stage does not');
select t.ok(money_summary() @> '{"waiting":600,"won":0,"finished":0,"invoiced":2760,"paid_this_month":0}','Money after invoicing');
select set_invoice_paid(id,true) from invoices where reference='INV-0001';
select t.ok(money_summary() @> '{"invoiced":900,"paid_this_month":1860}','Money after one is paid');
select t.refused($$select cancel_invoice(id) from invoices where reference='INV-0001'$$,'paid invoice cannot be cancelled');
select cancel_invoice(id) from invoices where reference='INV-0002';
select t.ok((select stage from job_board where quote_id=(select id from t.ids where k='dep'))='finished','cancelled: job goes back to finished');
select make_invoice(id) is not null from t.ids where k='dep';
select t.ok(issue_invoice(id)='INV-0003','replacement gets a new number') from invoices where status='draft';
select t.refused($$delete from quotes where id=(select id from t.ids where k='dep')$$,'quote with a cancelled invoice still cannot be deleted');

set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b';
select t.ok((select count(*) from job_board)=1 and (select count(*) from invoices)=0 and (select count(*) from invoice_items)=0,'firm B sees nothing of firm A');
select t.refused($$select make_invoice(id) from t.ids where k='won'$$,'firm B cannot invoice firm A''s job');
reset role; create table t.inv as select id, reference from invoices; grant select on t.inv to public; set role authenticated;
select t.refused($$select issue_invoice(id) from t.inv$$,'firm B cannot issue firm A''s invoice');
select t.refused($$select set_invoice_paid(id,true) from t.inv$$,'firm B cannot mark it paid');
select t.refused($$select cancel_invoice(id) from t.inv$$,'firm B cannot cancel it');
select t.untouched($$update jobs set days=9$$,'firm B cannot change firm A''s jobs');
insert into jobs(quote_id,company_id,finished_at) select id,'b0000000-0000-0000-0000-000000000000',now() from t.ids where k='bnovat';
update companies set address='9 Quay, Paignton';
select make_invoice(id) is not null from t.ids where k='bnovat';
select t.ok(issue_invoice(id)='INV-0001','each firm has its own numbers') from invoices;
select t.ok((select (vat_amount,total,vat_number is null)=(0,420.55,true) from invoices),'no VAT for a firm that is not registered');

reset role; insert into jobs(quote_id,company_id,finished_at) select id,'c0000000-0000-0000-0000-000000000000',now() from t.ids where k='closed';
update subscriptions set trial_ends_at=now()-interval '1 day' where company_id::text like 'c%';
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000c';
select t.ok((select count(*) from job_board)=1,'read-only firm can still look');
select t.refused($$update jobs set days=3$$,'read-only firm cannot change a job');
select t.refused($$select make_invoice(id) from t.ids where k='closed'$$,'read-only firm cannot invoice');

reset role; set role anon; set request.jwt.claim.sub='';
select t.refused($$select * from job_board$$,'signed-out: no job board');
select t.refused($$select * from invoices$$,'signed-out: no invoices');
select t.refused($$select * from jobs$$,'signed-out: no jobs');
select t.refused($$select money_summary()$$,'signed-out: no money');
select t.refused($$select make_invoice(gen_random_uuid())$$,'signed-out: no functions');
reset role;
select t.refused($$update invoices set total=1 where reference='INV-0001'$$,'even the database owner cannot alter a sent invoice');
select t.refused($$delete from invoices where reference='INV-0001'$$,'or delete one');
