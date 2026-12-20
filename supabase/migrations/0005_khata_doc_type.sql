-- =====================================================================
-- SLV Properties: 0005_khata_doc_type.sql
-- Adds 'khata_certificate' to doc_type enum.
-- Isolated in its own migration so PostgreSQL commits the new enum value
-- before 0006_plot_and_khata_rules.sql references it.
-- =====================================================================

alter type doc_type add value if not exists 'khata_certificate';
