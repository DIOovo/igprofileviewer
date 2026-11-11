-- Additive, server-owned snapshots. No changes to existing financial RPCs.
begin;
create table public.follower_tracker_snapshots (
 id uuid primary key,
 account_id uuid not null references public.app_users(id),
 username text not null check (username ~ '^[a-z0-9._]{1,30}$'),
 kind text not null check (kind in ('followers','following')),
 state jsonb not null default '{"report":null,"members":[],"pages":0,"total":null,"cursor":null,"cursors":[],"status":"running","capturedAt":null,"warnings":[]}',
 lease uuid,
 lease_expires_at timestamptz,
 reservation_id uuid references public.credit_reservations(id),
 step_id uuid,
 plan text,
 target_hash text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index follower_tracker_owner_idx on public.follower_tracker_snapshots(account_id,username,kind,created_at desc);
revoke all on public.follower_tracker_snapshots from public;
alter table public.follower_tracker_snapshots enable row level security;

alter table public.usage_ledger drop constraint usage_ledger_operation_check;
alter table public.usage_ledger add constraint usage_ledger_operation_check check(operation in
 ('profile_lookup','post_lookup','post_comments_lookup','highlights_list_lookup','highlight_detail_lookup','story_lookup','follower_tracker_lookup'));

create function public.claim_follower_tracker_step(
 p_account uuid,p_id uuid,p_username text,p_kind text,p_page integer,p_plan text,p_hash text
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare j public.follower_tracker_snapshots; r record;
 n integer; amount integer; token uuid; op uuid;
begin
 if p_kind not in ('followers','following') or p_username !~ '^[a-z0-9._]{1,30}$'
   or p_page<0 or p_page>=10 or p_plan not in ('free','plus','pro','team') then raise exception 'INVALID_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_username||':'||p_kind,0));
 perform public.recover_follower_tracker_leases(p_account);
 select * into j from public.follower_tracker_snapshots where id=p_id for update;
 if found then
   if j.account_id<>p_account or j.username<>p_username or j.kind<>p_kind then raise exception 'FORBIDDEN'; end if;
 else
   if p_page<>0 then raise exception 'INVALID_REQUEST'; end if;
   select * into j from public.follower_tracker_snapshots where account_id=p_account
     and username=p_username and kind=p_kind and
      ((state->>'status' in ('complete','incomplete') and updated_at>now()-interval '24 hours')
       or state->>'status'='running')
     order by created_at desc limit 1;
   if found then return jsonb_build_object('replay',true,'snapshot',to_jsonb(j)); end if;
   insert into public.follower_tracker_snapshots(id,account_id,username,kind)
     values(p_id,p_account,p_username,p_kind) returning * into j;
 end if;
 n:=(j.state->>'pages')::integer;
 if p_page<n or j.state->>'status'<>'running' then
   return jsonb_build_object('replay',true,'snapshot',to_jsonb(j));
 end if;
 if p_page<>n then raise exception 'INVALID_REQUEST'; end if;
 if j.lease is not null then raise exception 'IN_PROGRESS'; end if;
 amount:=case when n=0 then 15 else 10 end;
 token:=gen_random_uuid(); op:=gen_random_uuid();
 select * into r from public.reserve_profile_credits(p_account,op,amount);
 if r.reservation_id is null then raise exception 'INSUFFICIENT_CREDITS'; end if;
 update public.follower_tracker_snapshots set lease=token,lease_expires_at=now()+interval '2 minutes',
   reservation_id=r.reservation_id,step_id=op,plan=p_plan,target_hash=p_hash,updated_at=now()
   where id=j.id returning * into j;
 return jsonb_build_object('replay',false,'snapshot',to_jsonb(j));
end $$;

create function public.finish_follower_tracker_step(
 p_account uuid,p_id uuid,p_lease uuid,p_ok boolean,p_state jsonb,p_provider_credits integer,p_called boolean
) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare j public.follower_tracker_snapshots; amount integer; allocation jsonb;
begin
 select * into j from public.follower_tracker_snapshots where id=p_id and account_id=p_account for update;
 if not found or j.lease is distinct from p_lease or j.lease_expires_at<=now() then raise exception 'LEASE_EXPIRED'; end if;
 if p_ok and ((p_state->>'pages')::integer<>(j.state->>'pages')::integer+1
   or (p_state->>'pages')::integer>10 or jsonb_array_length(p_state->'members')>1000) then raise exception 'INVALID_STATE'; end if;
 select credits into amount from public.credit_reservations where id=j.reservation_id and status='reserved';
 if amount is null then raise exception 'RESERVATION_INVALID'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('grantId',grant_id,'credits',credits)),'[]')
   into allocation from public.credit_reservation_allocations where reservation_id=j.reservation_id;
 if p_ok then
   perform public.commit_credit_reservation(j.reservation_id);
 else
   perform public.release_credit_reservation(j.reservation_id);
   amount:=0;
 end if;
 insert into public.usage_ledger(request_id,account_id,username_hash,credits,operation,cache_hit,plan,
   grant_allocation,provider_call_performed,provider_credits_used,outcome)
 values(j.step_id,p_account,j.target_hash,amount,'follower_tracker_lookup',false,j.plan,
   allocation,p_called,p_provider_credits,case when p_ok then 'success' else 'provider_error' end);
 update public.follower_tracker_snapshots set state=case when p_ok then p_state
   else jsonb_set(state,'{status}','"failed"') end,
   lease=null,lease_expires_at=null,updated_at=now() where id=p_id;
end $$;
revoke all on function public.claim_follower_tracker_step(uuid,uuid,text,text,integer,text,text) from public;
revoke all on function public.finish_follower_tracker_step(uuid,uuid,uuid,boolean,jsonb,integer,boolean) from public;

create function public.recover_follower_tracker_leases(p_account uuid) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
declare j public.follower_tracker_snapshots;
begin
 for j in select * from public.follower_tracker_snapshots where account_id=p_account
  and lease is not null and lease_expires_at<=now() for update skip locked loop
  perform public.release_credit_reservation(j.reservation_id);
  insert into public.usage_ledger(request_id,account_id,username_hash,credits,operation,cache_hit,plan,
   grant_allocation,provider_call_performed,provider_credits_used,outcome)
  values(j.step_id,p_account,j.target_hash,0,'follower_tracker_lookup',false,j.plan,
   '[]'::jsonb,true,null,'provider_error') on conflict(request_id) do nothing;
  update public.follower_tracker_snapshots set lease=null,lease_expires_at=null,
   state=jsonb_set(state,'{status}','"failed"'),updated_at=now() where id=j.id;
 end loop;
end $$;
revoke all on function public.recover_follower_tracker_leases(uuid) from public;
commit;
