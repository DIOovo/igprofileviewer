insert into public.app_users(id,auth_provider_user_id) values
 ('00000000-0000-4000-8000-000000000001','tracker-test'),
 ('00000000-0000-4000-8000-000000000002','tracker-other');
select public.create_credit_pack_grant('00000000-0000-4000-8000-000000000001','pack_1000',now(),'tracker-fixture');
do $$
declare c jsonb; token uuid; result jsonb; r integer;
begin
 c:=public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','demo','following',0,'free','hash');
 token:=(c->'snapshot'->>'lease')::uuid;
 assert (select credits_remaining=985 from public.credit_grants where external_reference='tracker-fixture');
 begin
  perform public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','demo','following',0,'free','hash');
  raise exception 'expected busy';
 exception when others then assert sqlerrm='IN_PROGRESS'; end;
 begin
  perform public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011','demo','following',0,'free','hash');
  raise exception 'expected forbidden';
 exception when others then assert sqlerrm='FORBIDDEN'; end;
 result:='{"report":null,"pages":1,"members":[],"total":0,"cursor":null,"cursors":[],"status":"complete","warnings":[],"capturedAt":"2026-11-10T00:00:00Z"}';
 perform public.finish_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',token,true,result,15,true);
 assert (select count(*)=1 and sum(credits)=15 from public.usage_ledger where operation='follower_tracker_lookup');
 c:=public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','demo','following',0,'free','hash');
 assert (c->>'replay')::boolean;
 assert (select credits_remaining=985 from public.credit_grants where external_reference='tracker-fixture');
 c:=public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','demo','followers',0,'free','hash');
 perform public.finish_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013',(c->'snapshot'->>'lease')::uuid,false,c->'snapshot'->'state',5,true);
 assert (select credits_remaining=985 from public.credit_grants where external_reference='tracker-fixture');
 assert (select sum(credits)=15 and count(*)=2 from public.usage_ledger where operation='follower_tracker_lookup');
 c:=public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014','expired','following',0,'free','hash');
 update public.follower_tracker_snapshots set lease_expires_at=now()-interval '1 minute' where id='00000000-0000-4000-8000-000000000014';
 begin
  perform public.finish_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014',(c->'snapshot'->>'lease')::uuid,true,result,15,true);
  raise exception 'expected expiry';
 exception when others then assert sqlerrm='LEASE_EXPIRED'; end;
 c:=public.claim_follower_tracker_step('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014','expired','following',0,'free','hash');
 assert c->'snapshot'->'state'->>'status'='failed';
 assert (select credits_remaining=985 from public.credit_grants where external_reference='tracker-fixture');
 assert not exists(select 1 from information_schema.role_table_grants where grantee='PUBLIC' and table_name='follower_tracker_snapshots');
end $$;
