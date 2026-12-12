ALTER TABLE recording DROP CONSTRAINT recording_source_check;
ALTER TABLE recording ADD CONSTRAINT recording_source_check CHECK (source IN ('UPLOAD', 'STREAM', 'LIVE'));
ALTER TABLE recording ADD COLUMN stream_url varchar(2048);
ALTER TABLE recording ALTER COLUMN object_key_original DROP NOT NULL;
