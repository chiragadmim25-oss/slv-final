-- =====================================================================
-- SLV Properties: 0006_plot_and_khata_rules.sql
-- Adds editable display labels on required_documents, makes approved_plan
-- required for plots (relabeled "Approved layout / conversion order"),
-- and adds "Khata certificate" as optional by default for all types.
-- Required lists remain editable in Verification rules.
-- =====================================================================

-- 1. Add human-readable label column so each property type can customize wording
alter table required_documents
  add column if not exists label text;

-- Backfill clear default labels for existing rows
update required_documents
   set label = case doc_type
     when 'title_deed'              then 'Title deed'
     when 'tax_receipt'             then 'Tax receipt'
     when 'encumbrance_certificate' then 'Encumbrance certificate'
     when 'approved_plan'           then 'Approved plan'
     when 'owner_id_proof'          then 'Owner ID proof'
     when 'sale_agreement'          then 'Sale agreement'
     when 'khata_certificate'       then 'Khata certificate'
   end
 where label is null;

-- Enforce non-null label going forward
alter table required_documents
  alter column label set not null;

-- 2. Plots: require approved layout / conversion order with plot-specific label
update required_documents
   set is_required = true,
       label = 'Approved layout / conversion order'
 where property_type = 'plot'
   and doc_type = 'approved_plan';

-- 3. Add Khata certificate as optional by default across all property types
insert into required_documents (property_type, doc_type, label, is_required, sort_order) values
  ('apartment',  'khata_certificate', 'Khata certificate', false, 7),
  ('villa',      'khata_certificate', 'Khata certificate', false, 7),
  ('house',      'khata_certificate', 'Khata certificate', false, 7),
  ('plot',       'khata_certificate', 'Khata certificate', false, 7),
  ('commercial', 'khata_certificate', 'Khata certificate', false, 7)
on conflict (property_type, doc_type) do update
  set label = excluded.label;
