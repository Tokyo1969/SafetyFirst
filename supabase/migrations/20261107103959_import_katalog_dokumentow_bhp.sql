-- Import katalogu dokumentow BHP (7.11.2026). Plik odtworzony 4.12.2026 z historii migracji w bazie
-- (supabase_migrations.schema_migrations); tresc SQL bez zmian. Zastosowana, nie uruchamiac ponownie.
-- Uwaga: dane zrodlowe byly w tymczasowym schemacie tmp_import (usuwanym na koncu), ktorego nie ma w repo,
-- wiec na pustej bazie (np. supabase db reset, galaz podgladowa) ta migracja sie nie wykona.

alter table public.products add column if not exists doc_type text;
comment on column public.products.doc_type is 'Typ dokumentu (tekst swobodny, nie enum): instrukcja, procedura, rejestr, karta itd.';
insert into public.categories (slug, name, area, sort_order, is_active)
  select slug, name, 'bhp'::area_type, sort, false from tmp_import.cats where not reuse and lvl = 0;
insert into public.categories (slug, name, area, sort_order, is_active, parent_id)
  select c.slug, c.name, 'bhp'::area_type, c.sort, false, p.id
  from tmp_import.cats c join public.categories p on p.slug = c.parent_slug where not c.reuse and c.lvl = 1;
insert into public.products (sku, slug, type, category_id, area, title, short_description, doc_type, price_net_cents, status, is_visible, sort_order)
  select 'SF-2026-BHP' || lpad((i.seq + case when i.seq >= 2 then 1 else 0 end)::text, 4, '0'),
         sl.slug, 'document'::product_type, cat.id, 'bhp'::area_type, i.title,
         i.title || '. ' || t.sentence, t.name, 0, 'draft'::product_status, false, i.seq
  from tmp_import.items i
  join tmp_import.cats c on c.cid = i.cid
  join public.categories cat on cat.slug = c.slug
  join tmp_import.types t on t.tid = i.tid
  cross join lateral (select case when length(s0) > 90 then regexp_replace(left(s0, 90), '-[^-]*$', '') else s0 end as slug
    from (select regexp_replace(regexp_replace(lower(translate(replace(i.title, '¹', '-1'), 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ₂', 'acelnoszzacelnoszz2')), '[^a-z0-9]+', '-', 'g'), '^-+|-+$', '', 'g') as s0) x) sl;
insert into public.product_internal (product_id, source_filename, source_ref, notes)
  select p.id, 'oferta DIAGRAM bhp - dokumenty.md', c.path, n.note
  from tmp_import.items i
  join public.products p on p.sort_order = i.seq and p.sku like 'SF-2026-BHP%' and p.sku <> 'SF-2026-BHP0002'
  join tmp_import.cats c on c.cid = i.cid
  left join tmp_import.notes n on n.seq = i.seq;
update public.products set doc_type = 'karta' where sku = 'SF-2026-BHP0002' and doc_type is null;
drop schema tmp_import cascade;
