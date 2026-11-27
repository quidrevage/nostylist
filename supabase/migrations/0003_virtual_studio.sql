-- Virtual Studio: outfits created on the mannequin or recreated from a reference image,
-- plus the mannequin layer layout so a saved look re-opens exactly as it was arranged.

alter table public.outfits drop constraint if exists outfits_source_check;
alter table public.outfits
  add constraint outfits_source_check check (source in ('ai', 'manual', 'chat', 'mannequin', 'recreate'));

-- [{ "itemId": uuid, "dx": number, "dy": number, "scale": number, "z": number }]
alter table public.outfits add column if not exists layout jsonb;

alter table public.outfits drop constraint if exists outfits_layout_is_array;
alter table public.outfits
  add constraint outfits_layout_is_array check (layout is null or (jsonb_typeof(layout) = 'array' and jsonb_array_length(layout) <= 24));
