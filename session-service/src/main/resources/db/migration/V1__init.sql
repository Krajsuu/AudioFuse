-- Schemat usługi nagrań i analiz (schemat "session"; tworzy go Flyway, zob. spring.flyway.schemas).
-- Wygenerowany ze schematu, który wcześniej tworzył Hibernate (ddl-auto=update);
-- od tej wersji Hibernate tylko waliduje (ddl-auto=validate), a zmiany idą kolejnymi migracjami.

CREATE TABLE recording (
    id                  uuid             PRIMARY KEY,
    version             bigint           NOT NULL,
    user_id             uuid             NOT NULL,
    original_name       varchar(255)     NOT NULL,
    content_type        varchar(255)     NOT NULL,
    size_bytes          bigint           NOT NULL,
    duration_s          double precision,
    sample_rate         integer,
    channels            integer,
    source              varchar(255)     NOT NULL,
    status              varchar(255)     NOT NULL,
    progress            double precision NOT NULL,
    error_message       varchar(2000),
    object_key_original varchar(255)     NOT NULL,
    created_at          timestamp(6) with time zone NOT NULL,
    analyzed_at         timestamp(6) with time zone,
    analysis_config     jsonb,
    CONSTRAINT recording_source_check CHECK (source IN ('UPLOAD', 'STREAM')),
    CONSTRAINT recording_status_check CHECK (status IN ('UPLOADED', 'QUEUED', 'PROCESSING', 'DONE', 'FAILED'))
);
CREATE INDEX idx_recording_user_created ON recording (user_id, created_at);

CREATE TABLE segment (
    id            uuid             PRIMARY KEY,
    recording_id  uuid             NOT NULL REFERENCES recording (id),
    idx           integer          NOT NULL,
    start_s       double precision NOT NULL,
    end_s         double precision NOT NULL,
    transcript    text             NOT NULL,
    flagged       boolean          NOT NULL,
    words         jsonb            NOT NULL,
    scores        jsonb            NOT NULL,
    stt_ms        integer          NOT NULL,
    moderation_ms integer,
    CONSTRAINT uk_segment_recording_idx UNIQUE (recording_id, idx)
);

CREATE TABLE flag (
    id           uuid             PRIMARY KEY,
    recording_id uuid             NOT NULL REFERENCES recording (id),
    segment_id   uuid             NOT NULL REFERENCES segment (id),
    start_s      double precision NOT NULL,
    end_s        double precision NOT NULL,
    text         varchar(1000)    NOT NULL,
    category     varchar(255)     NOT NULL,
    score        double precision,
    source       varchar(255)     NOT NULL,
    action       varchar(255)     NOT NULL,
    status       varchar(255)     NOT NULL,
    dismissed_at timestamp(6) with time zone,
    CONSTRAINT flag_source_check CHECK (source IN ('BIELIK', 'LLM', 'USER')),
    CONSTRAINT flag_action_check CHECK (action IN ('MUTE', 'FLAG_ONLY')),
    CONSTRAINT flag_status_check CHECK (status IN ('ACTIVE', 'DISMISSED'))
);
CREATE INDEX idx_flag_recording_status ON flag (recording_id, status);
CREATE INDEX idx_flag_segment ON flag (segment_id);

CREATE TABLE recording_stats (
    id                    uuid             PRIMARY KEY,
    recording_id          uuid             NOT NULL REFERENCES recording (id),
    word_count            integer          NOT NULL,
    segment_count         integer          NOT NULL,
    flagged_segment_count integer          NOT NULL,
    flag_count            integer          NOT NULL,
    category_counts       jsonb            NOT NULL,
    muted_s               double precision NOT NULL,
    processing_s          double precision NOT NULL,
    rtf                   double precision,
    updated_at            timestamp(6) with time zone NOT NULL,
    CONSTRAINT uk_recording_stats_recording UNIQUE (recording_id)
);

CREATE TABLE moderated_version (
    id             uuid         PRIMARY KEY,
    recording_id   uuid         NOT NULL REFERENCES recording (id),
    object_key     varchar(255) NOT NULL,
    size_bytes     bigint       NOT NULL,
    flags_snapshot jsonb        NOT NULL,
    created_at     timestamp(6) with time zone NOT NULL
);
CREATE INDEX idx_moderated_version_recording_created ON moderated_version (recording_id, created_at);
