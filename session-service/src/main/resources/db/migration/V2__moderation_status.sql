-- Moderacja na żądanie: wiersz powstaje przy zleceniu (PENDING), plik i rozmiar
-- uzupełnia zdarzenie MODERATED z ai-service.
ALTER TABLE moderated_version ADD COLUMN moderation_status varchar(16) NOT NULL DEFAULT 'DONE';
ALTER TABLE moderated_version ALTER COLUMN moderation_status DROP DEFAULT;
ALTER TABLE moderated_version ADD COLUMN error text;
ALTER TABLE moderated_version ALTER COLUMN object_key DROP NOT NULL;
ALTER TABLE moderated_version ALTER COLUMN size_bytes DROP NOT NULL;
