-- One school per account, as required by loadContext.
create unique index if not exists one_school_per_account on public.school_members(user_id);
create or replace function public.add_team_member(member_email text)
returns void language plpgsql security definer set search_path='' as $$
declare sid uuid; uid uuid;
begin
 select school_id into sid from public.school_members where user_id=auth.uid() and role='admin';
 if sid is null then raise exception '학교 관리자만 추가할 수 있습니다.'; end if;
 select id into uid from auth.users where lower(email)=lower(trim(member_email)) and email_confirmed_at is not null and deleted_at is null;
 if uid is null then raise exception '이메일 인증을 완료한 미소속 계정을 확인하세요.'; end if;
 insert into public.school_members(school_id,user_id,role) values(sid,uid,'manager');
exception when unique_violation then raise exception '이미 학교에 연결된 계정입니다.';
end $$;
revoke all on function public.add_team_member(text) from public, anon;
grant execute on function public.add_team_member(text) to authenticated;
create table if not exists public.school_analysis (
 school_id uuid references public.schools(id) on delete cascade,
 kind text check(kind in ('waste','prep')),
 payload jsonb not null, revision int not null default 1,
 primary key(school_id,kind)
);
alter table public.school_analysis enable row level security;
revoke all on public.school_analysis from public,anon,authenticated;
grant select,insert,update on public.school_analysis to authenticated;
drop policy if exists team_analysis on public.school_analysis;
create policy team_analysis on public.school_analysis for all to authenticated
using(public.is_school_member(school_id)) with check(public.is_school_member(school_id));
