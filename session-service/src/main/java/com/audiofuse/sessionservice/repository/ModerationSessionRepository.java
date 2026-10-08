package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.DTO.CategoryCount;
import com.audiofuse.sessionservice.DTO.OverallStats;
import com.audiofuse.sessionservice.model.ModerationSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ModerationSessionRepository extends JpaRepository<ModerationSession, UUID> {
    List<ModerationSession> findByUserIDOrderByStartedAtDesc(UUID userID);
    @Query("""
    select new com.audiofuse.sessionservice.DTO.OverallStats(
        count(s),
        coalesce(sum(case when s.wasCensored = true then 1L else 0L end), 0L),
        coalesce(avg(s.avgLatencyMs), 0.0))
    from ModerationSession s
""")
    OverallStats getOverallStats();

    @Query("select c as category, count(s) as total from ModerationSession s join s.flaggedCategories c group by c order by count(s) desc")
    List<CategoryCount> countByCategory();

}
