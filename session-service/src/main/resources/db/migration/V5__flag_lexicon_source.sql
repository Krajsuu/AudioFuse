ALTER TABLE flag DROP CONSTRAINT flag_source_check;
ALTER TABLE flag ADD CONSTRAINT flag_source_check CHECK (source IN ('BIELIK', 'LLM', 'USER', 'LEXICON'));
