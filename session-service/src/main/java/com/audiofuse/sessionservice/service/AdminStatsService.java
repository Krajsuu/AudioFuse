package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.AdminDistributionsResponse;
import com.audiofuse.sessionservice.DTO.AdminDistributionsResponse.Bin;
import com.audiofuse.sessionservice.DTO.AdminDistributionsResponse.CategoryScores;
import com.audiofuse.sessionservice.DTO.AdminDistributionsResponse.ProcessingPoint;
import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.DTO.AdminStatsResponse.CategoryReview;
import com.audiofuse.sessionservice.DTO.AdminStatsResponse.FlagReview;
import com.audiofuse.sessionservice.DTO.AdminTimelineResponse;
import com.audiofuse.sessionservice.DTO.CategoryCount;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.model.Source;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminStatsService {
    public static final Set<Integer> TIMELINE_RANGES = Set.of(7, 30, 90);
    private static final List<String> KNOWN_CATEGORIES = List.of("vulgar", "hate", "sex", "self-harm");
    private static final int SCORE_BINS = 10;
    private static final double RTF_BIN = 0.1;
    private static final double RTF_MAX = 3.0;
    private static final int MAX_POINTS = 500;

    private final RecordingRepository recordings;
    private final RecordingStatsRepository stats;
    private final FlagRepository flags;
    private final NamedParameterJdbcTemplate jdbc;

    @Value("${admin.stats.timezone:Europe/Warsaw}")
    private String timezone;

    public AdminStatsResponse stats() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (RecordingStatus s : RecordingStatus.values()) {
            byStatus.put(s.name(), recordings.countByStatus(s));
        }
        Map<String, Long> bySource = new LinkedHashMap<>();
        for (Source s : Source.values()) {
            bySource.put(s.name(), recordings.countBySource(s));
        }
        long done = byStatus.get(RecordingStatus.DONE.name());
        long withMutes = flags.countRecordingsWithMutedFlags();

        Map<String, Object> moderated = jdbc.queryForMap("""
                select count(*) as files, count(distinct recording_id) as recordings
                from session.moderated_version where moderation_status = 'DONE'
                """, Map.of());

        return new AdminStatsResponse(
                recordings.count(),
                byStatus,
                bySource,
                recordings.sumDurationS(),
                stats.avgRtf(),
                withMutes,
                done == 0 ? 0.0 : 100.0 * withMutes / done,
                stats.sumMutedS(),
                ((Number) moderated.get("files")).longValue(),
                ((Number) moderated.get("recordings")).longValue(),
                flags.countAllActiveByCategory().stream().collect(Collectors.toMap(
                        CategoryCount::getCategory, CategoryCount::getTotal, (a, b) -> a, LinkedHashMap::new)),
                flagReview()
        );
    }

    private FlagReview flagReview() {
        List<CategoryReview> byCategory = jdbc.query("""
                select category,
                       count(*) filter (where status = 'ACTIVE')    as active,
                       count(*) filter (where status = 'DISMISSED') as dismissed
                from session.flag
                where source <> 'USER'
                group by category
                order by count(*) desc
                """, Map.of(), (rs, i) -> {
            long active = rs.getLong("active");
            long dismissed = rs.getLong("dismissed");
            return new CategoryReview(rs.getString("category"), active + dismissed, active, dismissed,
                    rate(dismissed, active + dismissed));
        });
        long active = byCategory.stream().mapToLong(CategoryReview::active).sum();
        long dismissed = byCategory.stream().mapToLong(CategoryReview::dismissed).sum();
        return new FlagReview(active + dismissed, active, dismissed, rate(dismissed, active + dismissed), byCategory);
    }

    public AdminTimelineResponse timeline(int days) {
        if (!TIMELINE_RANGES.contains(days)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parametr days musi być jedną z wartości: 7, 30, 90");
        }
        ZoneId zone = ZoneId.of(timezone);
        LocalDate to = LocalDate.now(zone);
        LocalDate from = to.minusDays(days - 1L);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("tz", zone.getId())
                .addValue("from", Timestamp.from(from.atStartOfDay(zone).toInstant()));

        Map<LocalDate, long[]> recCount = new HashMap<>();
        Map<LocalDate, Double> audioS = new HashMap<>();
        jdbc.query("""
                select (created_at at time zone :tz)::date as d, count(*) as n, coalesce(sum(duration_s), 0) as dur
                from session.recording
                where created_at >= :from
                group by d
                """, params, rs -> {
            LocalDate d = rs.getObject("d", LocalDate.class);
            recCount.put(d, new long[]{rs.getLong("n")});
            audioS.put(d, rs.getDouble("dur"));
        });

        Map<LocalDate, Map<String, Long>> flagsByDay = new HashMap<>();
        Set<String> categories = new TreeSet<>();
        jdbc.query("""
                select (created_at at time zone :tz)::date as d, category, count(*) as n
                from session.flag
                where created_at >= :from
                group by d, category
                """, params, rs -> {
            String c = rs.getString("category");
            categories.add(c);
            flagsByDay.computeIfAbsent(rs.getObject("d", LocalDate.class), k -> new TreeMap<>()).put(c, rs.getLong("n"));
        });

        Map<LocalDate, Double> mutedByDay = new HashMap<>();
        jdbc.query("""
                select (r.analyzed_at at time zone :tz)::date as d, coalesce(sum(s.muted_s), 0) as muted
                from session.recording_stats s join session.recording r on r.id = s.recording_id
                where r.analyzed_at >= :from
                group by d
                """, params, rs -> {
            mutedByDay.put(rs.getObject("d", LocalDate.class), rs.getDouble("muted"));
        });

        List<String> allCategories = new ArrayList<>(KNOWN_CATEGORIES);
        categories.stream().filter(c -> !allCategories.contains(c)).forEach(allCategories::add);

        List<AdminTimelineResponse.Day> timeline = new ArrayList<>(days);
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            Map<String, Long> found = flagsByDay.getOrDefault(d, Map.of());
            Map<String, Long> byCategory = new LinkedHashMap<>();
            allCategories.forEach(c -> byCategory.put(c, found.getOrDefault(c, 0L)));
            timeline.add(new AdminTimelineResponse.Day(
                    d.toString(),
                    recCount.getOrDefault(d, new long[]{0})[0],
                    round(audioS.getOrDefault(d, 0.0) / 3600.0, 4),
                    byCategory.values().stream().mapToLong(Long::longValue).sum(),
                    byCategory,
                    round(mutedByDay.getOrDefault(d, 0.0), 2)
            ));
        }
        return new AdminTimelineResponse(days, zone.getId(), allCategories, timeline);
    }

    public AdminDistributionsResponse distributions() {
        List<ProcessingPoint> points = jdbc.query("""
                select r.duration_s, s.processing_s, s.rtf
                from session.recording_stats s join session.recording r on r.id = s.recording_id
                where r.status = 'DONE' and r.duration_s > 0 and s.processing_s > 0
                order by r.analyzed_at desc nulls last
                limit :limit
                """, Map.of("limit", MAX_POINTS), (rs, i) -> new ProcessingPoint(
                round(rs.getDouble("duration_s"), 2),
                round(rs.getDouble("processing_s"), 2),
                rs.getObject("rtf") == null ? null : round(rs.getDouble("rtf"), 4)));

        List<Double> rtfs = jdbc.queryForList(
                "select rtf from session.recording_stats where rtf is not null", Map.of(), Double.class);

        Map<String, long[]> scoreBins = new TreeMap<>();
        jdbc.query("""
                select kv.key as category,
                       least(greatest(width_bucket(kv.value::double precision, 0, 1, :bins), 1), :bins) as bucket,
                       count(*) as n
                from session.segment s,
                     lateral jsonb_each_text(case when jsonb_typeof(s.scores) = 'object' then s.scores else '{}'::jsonb end) kv
                where kv.value ~ '^-?[0-9]+(\\.[0-9]+)?([eE][-+]?[0-9]+)?$'
                group by kv.key, bucket
                """, Map.of("bins", SCORE_BINS), rs -> {
            scoreBins.computeIfAbsent(rs.getString("category"), k -> new long[SCORE_BINS])[rs.getInt("bucket") - 1]
                    += rs.getLong("n");
        });

        List<CategoryScores> scoreHistograms = new ArrayList<>();
        for (String c : orderCategories(scoreBins.keySet())) {
            long[] counts = scoreBins.get(c);
            List<Bin> bins = new ArrayList<>(SCORE_BINS);
            for (int i = 0; i < SCORE_BINS; i++) {
                bins.add(new Bin(round(i / (double) SCORE_BINS, 2), round((i + 1) / (double) SCORE_BINS, 2), counts[i]));
            }
            scoreHistograms.add(new CategoryScores(c, java.util.Arrays.stream(counts).sum(), bins));
        }
        return new AdminDistributionsResponse(points, rtfHistogram(rtfs), scoreHistograms);
    }

    static List<Bin> rtfHistogram(List<Double> rtfs) {
        if (rtfs.isEmpty()) return List.of();
        double max = Math.min(RTF_MAX, rtfs.stream().mapToDouble(Double::doubleValue).max().orElse(1.0));
        int n = Math.max(10, (int) Math.ceil(max / RTF_BIN));
        long[] counts = new long[n];
        for (double v : rtfs) {
            counts[Math.min(n - 1, Math.max(0, (int) Math.floor(v / RTF_BIN)))]++;
        }
        List<Bin> bins = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            bins.add(new Bin(round(i * RTF_BIN, 2), round((i + 1) * RTF_BIN, 2), counts[i]));
        }
        return bins;
    }

    private static List<String> orderCategories(Set<String> present) {
        List<String> ordered = new ArrayList<>(KNOWN_CATEGORIES.stream().filter(present::contains).toList());
        present.stream().filter(c -> !ordered.contains(c)).forEach(ordered::add);
        return ordered;
    }

    private static double rate(long part, long total) {
        return total == 0 ? 0.0 : (double) part / total;
    }

    private static double round(double v, int places) {
        double f = Math.pow(10, places);
        return Math.round(v * f) / f;
    }
}
