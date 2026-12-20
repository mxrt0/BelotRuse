-- Table chat: players can report someone for what they wrote in the chat.
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check
    check (reason in ('abuse', 'name', 'spam', 'cheating', 'chat'));
