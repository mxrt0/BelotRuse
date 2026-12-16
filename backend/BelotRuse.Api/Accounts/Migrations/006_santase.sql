-- Santase (66) matches and ratings use the same tables as Belote and poker.
alter table public.matches drop constraint if exists matches_game_check;
alter table public.matches add constraint matches_game_check check (game in ('belote', 'poker', 'santase'));

alter table public.ratings drop constraint if exists ratings_game_check;
alter table public.ratings add constraint ratings_game_check check (game in ('belote', 'poker', 'santase'));
